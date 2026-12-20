import React, { useState } from 'react';
import { CheckCircle2, Copy, MessageSquare, ShieldAlert } from 'lucide-react';
import { Modal } from './Modal';
import { formatINR } from '../utils/fraudEngine';

export function DailyFlashModal({ open, onClose, summary }) {
  const [copied, setCopied] = useState(false);

  const messageText = `📊 *Jai Kishan Traders — 7:00 PM Daily Report*
🗓 Date: ${new Date().toLocaleDateString('en-IN')}

💰 *Cash Position (3 Offices):*
• Main HQ: ${formatINR(summary.branchCash.HQ)}
• Branch 1: ${formatINR(summary.branchCash.B1)}
• Branch 2: ${formatINR(summary.branchCash.B2)}
• *Total Cash:* ${formatINR(summary.totalCash)}

🚨 *Red Flags Requiring Attention (${summary.redFlagsCount}):*
${summary.topAlerts.map((a) => `• [${a.branch}] ${a.text}`).join('\n')}

✅ *Owner Approvals Pending:* ${summary.pendingApprovals} items (${formatINR(summary.pendingApprovalAmt)})
🏦 *Pending F&I + OEM Payouts:* ${formatINR(summary.pendingFI)}
🔧 *Open Job Cards (Old Part Pending):* ${summary.oldPartPending}
📦 *In-Transit Transfers:* ${summary.inTransitCount}

Reply *APPROVE / CHECK* in Jai Kishan Traders App (5 min daily review).`;

  const copyMsg = () => {
    navigator.clipboard?.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="7:00 PM Automated WhatsApp Owner Summary"
      subtitle="Roz shaam owner ko sirf ye 1 message milta hai — register check karne ki zaroorat nahi!"
      size="max-w-lg"
    >
      <div className="rounded-xl border border-emerald-200 bg-[#E7F8EE] p-4 shadow-inner">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-emerald-800">
          <MessageSquare className="h-4 w-4" />
          WhatsApp Business Alert Preview
        </div>
        <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-slate-800">
          {messageText}
        </pre>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
          Sent only to Owner's verified mobile number.
        </span>
        <button
          onClick={copyMsg}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
        >
          {copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied!' : 'Copy WhatsApp Message'}
        </button>
      </div>
    </Modal>
  );
}
