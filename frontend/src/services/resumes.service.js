import api from './api';

export const resumesService = {
  async upload(file, onProgress) {
    const formData = new FormData();
    formData.append('resume', file);

    const { data } = await api.post('/resumes', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });
    return data.data?.resume;
  },

  async getMine() {
    const { data } = await api.get('/resumes/me');
    return data.data?.resume;
  },

  async getMetadata(resumeId) {
    const { data } = await api.get(`/resumes/${resumeId}`);
    return data.data?.resume;
  },

  async download(resumeId, fallbackFilename = 'resume.pdf') {
    const response = await api.get(`/resumes/${resumeId}/download`, {
      responseType: 'blob',
    });

    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match ? match[1] : fallbackFilename;

    const blobUrl = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return filename;
  },

  async remove(resumeId) {
    const { data } = await api.delete(`/resumes/${resumeId}`);
    return data.data;
  },
};
