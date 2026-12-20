const { YoutubeCache } = require("../models/YoutubeCache");
const logger = require("../config/logger");
const AppError = require("../utils/AppError");

const YOUTUBE_SEARCH_ENDPOINT = "https://www.googleapis.com/youtube/v3/search";
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FETCH_TIMEOUT_MS = 6000;

// Lightweight in-process cache to cut quota use even across rapid requests or unit tests
const memoryCache = new Map();

function getCacheTtlMs() {
    const raw = Number(process.env.YOUTUBE_CACHE_TTL_MS);
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_CACHE_TTL_MS;
}

/**
 * Strictly sanitizes a query topic so ONLY generic skill/technology names
 * are ever sent to the YouTube API. Rejects emails, phone numbers, URLs,
 * and overly long prose that could accidentally contain candidate PII or resume text.
 */
function sanitizeLearningTopic(rawTopic) {
    const trimmed = String(rawTopic || "").trim();
    if (!trimmed) {
        throw AppError.badRequest("Skill topic is required", undefined, "INVALID_SKILL_TOPIC");
    }

    // Reject obvious PII patterns or multi-sentence resume snippets
    if (
        /[@]/.test(trimmed) ||
        /https?:\/\//i.test(trimmed) ||
        /\b\d{7,}\b/.test(trimmed.replace(/[\s\-()]/g, "")) ||
        trimmed.length > 60 ||
        trimmed.split(/\s+/).length > 6
    ) {
        throw AppError.badRequest(
            "Only short generic skill or technology names may be searched on YouTube.",
            undefined,
            "UNSAFE_YOUTUBE_QUERY"
        );
    }

    const cleaned = trimmed.replace(/[^A-Za-z0-9.+#/&\-\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!cleaned) {
        throw AppError.badRequest("Skill topic contains no searchable characters", undefined, "INVALID_SKILL_TOPIC");
    }

    return cleaned;
}

function buildSearchUrl(topic, level = "beginner") {
    const levelLabel = level === "intermediate" ? "intermediate" : level === "all" ? "" : "beginner";
    const query = [topic, levelLabel, "tutorial"].filter(Boolean).join(" ");
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function decodeHtmlSnippet(str) {
    return String(str || "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">");
}

function makeFallbackResponse(topic, level, reason, message) {
    return {
        topic,
        level,
        source: "search_link_fallback",
        reason,
        message,
        cached: false,
        videos: [],
        fallbackSearchUrl: buildSearchUrl(topic, level)
    };
}

function clearMemoryCache() {
    memoryCache.clear();
}

async function readDbCache(cacheKey) {
    try {
        const doc = await YoutubeCache.findOne({
            cacheKey,
            expiresAt: { $gt: new Date() }
        }).lean();
        if (doc && Array.isArray(doc.videos) && doc.videos.length > 0) {
            return doc.videos;
        }
    } catch {
        // Non-fatal: continue gracefully without DB cache
    }
    return null;
}

async function writeDbCache(cacheKey, topic, level, videos) {
    if (!Array.isArray(videos) || videos.length === 0) return;
    const ttlMs = getCacheTtlMs();
    try {
        await YoutubeCache.findOneAndUpdate(
            { cacheKey },
            {
                $set: {
                    cacheKey,
                    topic,
                    level,
                    videos,
                    fetchedAt: new Date(),
                    expiresAt: new Date(Date.now() + ttlMs)
                }
            },
            { upsert: true, returnDocument: "after" }
        );
    } catch {
        // Non-fatal cache write failure
    }
}

/**
 * Fetches actual tutorial videos from YouTube Data API v3 on the server side only.
 * Never exposes YOUTUBE_API_KEY and never invents fake video metadata.
 */
async function searchLearningVideos({ skill, level = "beginner", maxResults = 4 } = {}) {
    const topic = sanitizeLearningTopic(skill);
    const normalizedLevel = ["beginner", "intermediate", "all"].includes(level) ? level : "beginner";
    const safeLimit = Math.min(Math.max(Number(maxResults) || 4, 1), 6);
    const cacheKey = `skill:${topic.toLowerCase()}:${normalizedLevel}:${safeLimit}`;
    const fallbackSearchUrl = buildSearchUrl(topic, normalizedLevel);

    // 1. Check in-memory cache first
    const memHit = memoryCache.get(cacheKey);
    if (memHit && memHit.expiresAt > Date.now()) {
        return {
            topic,
            level: normalizedLevel,
            source: "youtube_cache",
            reason: "CACHE_HIT",
            cached: true,
            videos: memHit.videos,
            fallbackSearchUrl
        };
    }

    // 2. Check persistent MongoDB cache
    const dbVideos = await readDbCache(cacheKey);
    if (dbVideos) {
        memoryCache.set(cacheKey, {
            videos: dbVideos,
            expiresAt: Date.now() + getCacheTtlMs()
        });
        return {
            topic,
            level: normalizedLevel,
            source: "youtube_cache",
            reason: "CACHE_HIT",
            cached: true,
            videos: dbVideos,
            fallbackSearchUrl
        };
    }

    // 3. Require server-side API key; otherwise return clearly labeled search link
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey || !String(apiKey).trim()) {
        return makeFallbackResponse(
            topic,
            normalizedLevel,
            "API_KEY_NOT_CONFIGURED",
            "YouTube Data API key is not configured on the server. Use the verified YouTube search link below."
        );
    }

    // 4. Call YouTube Data API v3 using generic skill topic only
    const levelKeyword = normalizedLevel === "all" ? "" : normalizedLevel;
    const searchQuery = [topic, levelKeyword, "tutorial"].filter(Boolean).join(" ");
    const params = new URLSearchParams({
        part: "snippet",
        type: "video",
        videoEmbeddable: "true",
        safeSearch: "strict",
        relevanceLanguage: "en",
        maxResults: String(safeLimit),
        q: searchQuery,
        key: String(apiKey).trim()
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
        const response = await fetch(`${YOUTUBE_SEARCH_ENDPOINT}?${params.toString()}`, {
            method: "GET",
            signal: controller.signal
        });

        if (!response.ok) {
            let apiReason = "";
            let apiMessage = "";
            try {
                const errBody = await response.json();
                apiReason = errBody?.error?.errors?.[0]?.reason || "";
                apiMessage = String(errBody?.error?.message || "").replace(String(apiKey).trim(), "[REDACTED]");
            } catch {
                apiReason = "";
            }

            if (response.status === 403 && /quota|rateLimit|dailyLimit/i.test(apiReason)) {
                logger.warn("YouTube Data API quota exceeded", { topic, status: response.status });
                return makeFallbackResponse(
                    topic,
                    normalizedLevel,
                    "QUOTA_EXCEEDED",
                    "YouTube API quota limit reached. Use the direct YouTube search link below to browse tutorials."
                );
            }

            if (response.status === 403 && /accessNotConfigured/i.test(apiReason)) {
                logger.warn("YouTube Data API v3 is not enabled for this Google Cloud project", {
                    topic,
                    status: response.status
                });
                return makeFallbackResponse(
                    topic,
                    normalizedLevel,
                    "API_NOT_ENABLED",
                    "YouTube Data API v3 is not enabled for the configured API key. Enable it in Google Cloud Console or use the direct YouTube search link below."
                );
            }

            if ((response.status === 400 || response.status === 403) && /keyInvalid|ipRefererBlocked|forbidden/i.test(apiReason)) {
                logger.warn("YouTube Data API key rejected or restricted", {
                    topic,
                    status: response.status,
                    reason: apiReason
                });
                return makeFallbackResponse(
                    topic,
                    normalizedLevel,
                    "API_KEY_INVALID_OR_RESTRICTED",
                    "The server's YouTube API key was rejected or restricted. Check API key restrictions in Google Cloud Console, or use the direct search link below."
                );
            }

            logger.warn("YouTube Data API returned non-OK status", {
                topic,
                status: response.status,
                reason: apiReason || "unknown",
                detail: apiMessage ? apiMessage.slice(0, 180) : undefined
            });

            return makeFallbackResponse(
                topic,
                normalizedLevel,
                "YOUTUBE_API_ERROR",
                "YouTube tutorials could not be fetched right now. Use the direct YouTube search link below."
            );
        }

        const data = await response.json();
        const items = Array.isArray(data?.items) ? data.items : [];

        const videos = items
            .map((item) => {
                const videoId = item?.id?.videoId;
                const snippet = item?.snippet;
                if (!videoId || !snippet?.title) return null;

                const thumbnailUrl =
                    snippet.thumbnails?.medium?.url ||
                    snippet.thumbnails?.high?.url ||
                    snippet.thumbnails?.default?.url ||
                    "";

                return {
                    videoId: String(videoId),
                    title: decodeHtmlSnippet(snippet.title),
                    channelTitle: decodeHtmlSnippet(snippet.channelTitle || ""),
                    thumbnailUrl: String(thumbnailUrl),
                    watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(String(videoId))}`,
                    description: decodeHtmlSnippet(snippet.description || "").slice(0, 200),
                    publishedAt: snippet.publishedAt ? String(snippet.publishedAt) : "",
                    level: normalizedLevel
                };
            })
            .filter(Boolean);

        if (videos.length === 0) {
            return makeFallbackResponse(
                topic,
                normalizedLevel,
                "NO_RESULTS",
                "No matching tutorial videos were returned for this topic. Try the direct YouTube search link."
            );
        }

        memoryCache.set(cacheKey, {
            videos,
            expiresAt: Date.now() + getCacheTtlMs()
        });
        await writeDbCache(cacheKey, topic, normalizedLevel, videos);

        return {
            topic,
            level: normalizedLevel,
            source: "youtube_api",
            reason: "OK",
            cached: false,
            videos,
            fallbackSearchUrl
        };
    } catch (err) {
        logger.warn("YouTube Data API request failed", {
            topic,
            reason: err && err.name === "AbortError" ? "timeout" : "network_error"
        });
        return makeFallbackResponse(
            topic,
            normalizedLevel,
            "YOUTUBE_API_UNAVAILABLE",
            "Unable to reach YouTube right now. Use the direct YouTube search link below."
        );
    } finally {
        clearTimeout(timeout);
    }
}

module.exports = {
    sanitizeLearningTopic,
    buildSearchUrl,
    searchLearningVideos,
    clearMemoryCache
};
