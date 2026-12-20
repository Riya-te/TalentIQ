import { FileKey2, MailCheck, ShieldCheck } from 'lucide-react';
import { RecruitmentNetwork } from './RecruitmentNetwork';

/**
 * Complete Tab 3 Product Experience composition: Secure Hiring Operations.
 * Showcases tenant isolation network, RBAC pills, invitation security & document vault.
 */
export function SecureWorkspaceScene() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] space-y-4">
      <RecruitmentNetwork />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: 'RBAC Enforced',
            desc: 'Admin, Recruiter & Candidate',
          },
          {
            icon: MailCheck,
            title: 'Hashed Invites',
            desc: 'Single-use SHA-256 tokens',
          },
          {
            icon: FileKey2,
            title: 'Private Vault',
            desc: 'Authorized PDF/DOCX streams',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-xl border border-[#DDEAFF] bg-white/95 p-3.5 shadow-sm backdrop-blur-xs"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF3FF] text-[#3563F6]">
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-2 text-xs font-semibold text-[#0B1020]">{item.title}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{item.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
