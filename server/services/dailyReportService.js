const ExcelJS = require("exceljs");
const { getDailyReport } = require("../controller/reportController");
const { sendEmail } = require("./emailService");

const getTodayIST = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type) => parts.find((p) => p.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
};

// Reuse existing report controller
const fetchReportData = async (date) => {
  let statusCode = 200;
  let result;

  const req = {
    query: {
      date,
      deliveryBoyId: "all",
    },
  };

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },

    json(data) {
      result = data;
      return this;
    },
  };

  await getDailyReport(req, res);

  if (statusCode !== 200 || !result?.summary) {
    throw new Error(result?.message || "Daily report generation failed");
  }

  return result;
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

const getSummaryRows = (summary) => [
  ["Total Net Sales", summary.totalGrossSales, "money"],
  ["Payment Collected", summary.paymentCollected, "money"],
  ["Outstanding Balance", summary.totalOutstanding, "money"],
  ["Pending Balance", summary.pendingAmount, "money"],
  ["Credit Note", summary.creditAmount, "money"],
  ["Debit Note", summary.debitAmount, "money"],
  ["Freight", summary.freightAmount, "money"],
  ["FOC Amount", summary.focAmount, "money"],
  ["RTV Amount", summary.rtvAmount, "money"],
  ["Total Orders", summary.totalOrders, "number"],
  ["Revenue Orders", summary.revenueOrders, "number"],
  [
    "FOC Orders",
    Number(summary.totalOrders || 0) - Number(summary.revenueOrders || 0),
    "number",
  ],
  ["Total Chicken (KG)", summary.totalChickenKG, "number"],
  ["Total Eggs (PCS)", summary.totalEggPCS, "number"],
];

const getGrandTotal = (payments) =>
  payments.reduce((sum, p) => {
    return Number(p.IsRevenue) === 1 &&
      Number(p.PaymentModeID) !== 4 &&
      String(p.ModeName).trim().toUpperCase() !== "FOC"
      ? sum + Number(p.ModeTotal || 0)
      : sum;
  }, 0);

// Excel Styling
const styleSheet = (sheet) => {
  const header = sheet.getRow(1);

  header.height = 28;

  header.eachCell((cell) => {
    cell.font = {
      bold: true,
      color: { argb: "FFFFFFFF" },
      size: 11,
    };

    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF166534" },
    };

    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
    };
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    row.height = 22;

    row.eachCell((cell) => {
      cell.border = {
        bottom: {
          style: "thin",
          color: { argb: "FFE5E7EB" },
        },
      };

      if (rowNumber % 2 === 0) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF0FDF4" },
        };
      }
    });
  });
};

// Generate Excel Attachment
const generateExcel = async (report) => {
  const workbook = new ExcelJS.Workbook();

  workbook.creator = "The Hens Co ERP";
  workbook.created = new Date();

  // Sheet 1: Summary
  const summarySheet = workbook.addWorksheet("Daily Summary");

  summarySheet.columns = [
    { header: "Particulars", key: "label", width: 35 },
    { header: "Value", key: "value", width: 22 },
  ];

  summarySheet.addRow(["Report Date", report.date]);

  getSummaryRows(report.summary).forEach(([label, value, type]) => {
    const row = summarySheet.addRow([label, Number(value || 0)]);

    row.getCell(2).numFmt = type === "money" ? '"₹"#,##0.00' : "#,##0.##";
  });

  styleSheet(summarySheet);

  // Sheet 2: Item-wise Distribution
  const productSheet = workbook.addWorksheet("Item Distribution");

  productSheet.columns = [
    { header: "Item Description", key: "product", width: 35 },
    { header: "Weight", key: "weight", width: 20 },
    { header: "Quantity", key: "qty", width: 15 },
    { header: "Unit Rate", key: "rate", width: 18 },
    { header: "Total Amount", key: "amount", width: 20 },
  ];

  (report.products || []).forEach((p) => {
    productSheet.addRow([
      p.ProductType,
      p.Weight || "-",
      Number(p.Qty || 0),
      Number(p.Rate || 0),
      Number(p.Amount || 0),
    ]);
  });

  productSheet.getColumn(4).numFmt = '"₹"#,##0.00';
  productSheet.getColumn(5).numFmt = '"₹"#,##0.00';

  styleSheet(productSheet);

  // Sheet 3: Collection Summary
  const paymentSheet = workbook.addWorksheet("Collection Summary");

  paymentSheet.columns = [
    { header: "Payment Mode", key: "mode", width: 35 },
    { header: "Amount", key: "amount", width: 22 },
  ];

  (report.payments || []).forEach((p) => {
    paymentSheet.addRow([p.ModeName, Number(p.ModeTotal || 0)]);
  });

  const totalRow = paymentSheet.addRow([
    "GRAND TOTAL COLLECTION",
    getGrandTotal(report.payments || []),
  ]);

  paymentSheet.getColumn(2).numFmt = '"₹"#,##0.00';

  styleSheet(paymentSheet);

  totalRow.font = { bold: true };

  return Buffer.from(await workbook.xlsx.writeBuffer());
};

// Generate Email HTML
const generateEmailHTML = (report) => {
  const summaryRows = getSummaryRows(report.summary)
    .map(
      ([label, value, type]) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;">
          ${escapeHtml(label)}
        </td>
        <td style="padding:10px;text-align:right;
          font-weight:bold;border-bottom:1px solid #e5e7eb;">
          ${
            type === "money"
              ? `₹${money(value)}`
              : Number(value || 0).toLocaleString("en-IN")
          }
        </td>
      </tr>
    `,
    )
    .join("");

  const productRows = (report.products || [])
    .map(
      (p) => `
      <tr>
        <td style="padding:8px;">${escapeHtml(p.ProductType)}</td>
        <td style="padding:8px;">${escapeHtml(p.Weight || "-")}</td>
        <td style="padding:8px;text-align:right;">${Number(p.Qty || 0)}</td>
        <td style="padding:8px;text-align:right;">₹${money(p.Rate)}</td>
        <td style="padding:8px;text-align:right;">₹${money(p.Amount)}</td>
      </tr>
    `,
    )
    .join("");

  const paymentRows = (report.payments || [])
    .map(
      (p) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #ddd;">
          ${escapeHtml(p.ModeName)}
        </td>
        <td style="padding:8px;text-align:right;border-bottom:1px solid #ddd;">
          ₹${money(p.ModeTotal)}
        </td>
      </tr>
    `,
    )
    .join("");

  return `
    <div style="font-family:Arial,sans-serif;background:#f5f7fa;padding:20px;">
      <div style="max-width:800px;margin:auto;background:white;
        border:1px solid #ddd;border-radius:10px;overflow:hidden;">

        <div style="background:#166534;color:white;padding:25px;text-align:center;">
          <h1 style="margin:0;">THE HENS CO</h1>
          <h3 style="margin:10px 0;">Daily Collection Report</h3>
          <p>Report Date: ${escapeHtml(report.date)} | Full Shop (All)</p>
        </div>

        <div style="padding:25px;">

          <p>Dear Team,</p>

          <p>Please find below today's business performance
          and collection summary as recorded at report generation time.</p>

          <h3 style="color:#166534;">Business Summary</h3>

          <table style="width:100%;border-collapse:collapse;">
            ${summaryRows}
          </table>

          <h3 style="color:#166534;margin-top:25px;">
            Item-wise Distribution
          </h3>

          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <tr style="background:#166534;color:white;">
              <th style="padding:10px;">Item</th>
              <th style="padding:10px;">Weight</th>
              <th style="padding:10px;">Qty</th>
              <th style="padding:10px;">Rate</th>
              <th style="padding:10px;">Amount</th>
              
            </tr>
            ${productRows}
          </table>

          <h3 style="color:#166534;margin-top:25px;">
            Collection Summary
          </h3>

          <table style="width:100%;border-collapse:collapse;">
            ${paymentRows}

            <tr style="background:#dcfce7;font-weight:bold;">
              <td style="padding:12px;">GRAND TOTAL COLLECTION</td>
              <td style="padding:12px;text-align:right;">
                ₹${money(getGrandTotal(report.payments || []))}
              </td>
            </tr>
          </table>

          <p style="margin-top:25px;">
            The detailed Excel report is attached to this email.
          </p>

          <p>Regards,<br><strong>The Hens Co ERP</strong></p>

        </div>

        <div style="background:#f3f4f6;padding:15px;text-align:center;
          font-size:12px;color:#6b7280;">
          This is an automatically generated email.
          Please do not reply.
        </div>

      </div>
    </div>
  `;
};

// Main Function
const sendDailyReport = async ({ date = getTodayIST(), recipients } = {}) => {
  const emails = (recipients || process.env.DAILY_REPORT_RECIPIENTS || "")
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean);

  if (!emails.length) {
    throw new Error("Daily report recipients are missing");
  }

  console.log(`Generating Hens Co report for ${date}`);

  const report = await fetchReportData(date);

  const excelBuffer = await generateExcel(report);

  const html = generateEmailHTML(report);

  const info = await sendEmail({
    to: emails,
    subject: `The Hens Co | Daily Collection Report | ${date}`,
    html,
    attachments: [
      {
        filename: `HensCo_Daily_Report_${date}.xlsx`,
        content: excelBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    ],
  });

  return {
    success: (info.rejected || []).length === 0,
    date,
    accepted: info.accepted,
    rejected: info.rejected,
    messageId: info.messageId,
  };
};

module.exports = {
  sendDailyReport,
  fetchReportData,
  getTodayIST,
};
