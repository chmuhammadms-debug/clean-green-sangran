import { useState } from "react";
import "./FundDonationReports.css";

const months = [
  ["2026-07", "July", "جولائی"],
  ["2026-08", "August", "اگست"],
  ["2026-09", "September", "ستمبر"],
  ["2026-10", "October", "اکتوبر"],
  ["2026-11", "November", "نومبر"],
];

const formatAmount = new Intl.NumberFormat("en-PK", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default function FundDonationReports({ language, records }) {
  const ur = language === "ur";
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function downloadReport(periods) {
    setBusy(true);
    setFailed(false);
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF();
      let page = 0;

      for (const [period, label] of periods) {
        const donations = records.filter(({ date }) => date?.startsWith(period))
          .sort((a, b) => a.date.localeCompare(b.date));
        if (!donations.length) throw new Error("No public donations for this month");
        const total = donations.reduce((sum, donation) => sum + Math.round(donation.amount * 100), 0) / 100;
        let position = 0;

        while (position < donations.length) {
          if (page > 0) pdf.addPage();
          page += 1;
          pdf.setTextColor("#12482c");
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(11);
          pdf.text("CLEAN & GREEN SANGRAN  /  CENTRAL FUND", 16, 18);
          pdf.setFontSize(22);
          pdf.text(`${label} 2026 Donation Report`, 16, 30);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(10);
          pdf.text(`${donations.length} verified donations  |  PKR ${formatAmount.format(total)}`, 16, 39);
          pdf.setFillColor("#12482c");
          pdf.rect(16, 46, 178, 8, "F");
          pdf.setTextColor("#ffffff");
          pdf.text("No.", 19, 51.3);
          pdf.text("Date", 35, 51.3);
          pdf.text("Donor name", 65, 51.3);
          pdf.text("Amount (PKR)", 190, 51.3, { align: "right" });
          pdf.setTextColor("#173629");

          let y = 54;
          while (position < donations.length) {
            const { date, person, amount } = donations[position];
            const name = pdf.splitTextToSize(String(person || "Unknown"), 91);
            const height = Math.max(7, name.length * 4 + 2);
            if (y + height > 269) break;
            if (position % 2 === 0) {
              pdf.setFillColor("#edf6ef");
              pdf.rect(16, y, 178, height, "F");
            }
            pdf.text(String(position + 1), 19, y + 4.8);
            pdf.text(date, 35, y + 4.8);
            pdf.text(name, 65, y + 4.8);
            pdf.text(formatAmount.format(amount), 190, y + 4.8, { align: "right" });
            y += height;
            position += 1;
          }
          pdf.setFontSize(9);
          pdf.text("cleangreensangran.com", 16, 284);
          pdf.text(`Page ${page}`, 194, 284, { align: "right" });
        }
      }

      const periodName = periods.map(([period]) => period);
      pdf.save(`Sangran-Donations-${periodName.length === 1 ? periodName[0] : `${periodName[0]}-to-${periodName.at(-1)}`}.pdf`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="fund-donation-reports" dir={ur ? "rtl" : "ltr"}>
      <summary>{ur ? "ماہانہ عطیات کی PDF رپورٹس" : "Monthly Donation PDFs"}</summary>
      <div className="fund-donation-reports__links">
        {months.map(([period, english, urdu]) => (
          <button type="button" key={period} disabled={busy} onClick={() => downloadReport([[period, english]])}>
            {ur ? urdu : english} 2026 <span>PDF</span>
          </button>
        ))}
        <button type="button" disabled={busy} onClick={() => downloadReport(months)}>
          {ur ? "جولائی تا نومبر 2026" : "July to November 2026"} <span>PDF</span>
        </button>
      </div>
      {failed && <p role="alert">{ur ? "PDF تیار نہیں ہو سکی۔ دوبارہ کوشش کریں۔" : "Could not create the PDF. Please try again."}</p>}
    </details>
  );
}
