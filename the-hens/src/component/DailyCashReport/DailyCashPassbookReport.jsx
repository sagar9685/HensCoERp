import React, { useEffect, useState, useMemo, useRef } from "react";

import { useDispatch, useSelector } from "react-redux";

import {
  Wallet,
  HandCoins,
  Banknote,
  CalendarDays,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  UserRound,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Filter,
  Loader2,
  X,
} from "lucide-react";

import * as XLSX from "xlsx";

import {
  fetchDeliveryCashAccounts,
  fetchDeliveryDailyCashReport,
  fetchDailyCashReportExport,
  clearDailyCashReport,
} from "../../features/deliveryPassbookSlice";

import styles from "./DailyCashReport.module.css";

import UserSideBar from "../user/UserSidebar";
import UserNavbar from "../user/UserNavBar";

// =====================================================
// HELPERS
// =====================================================

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getMonthStart = () => {
  const now = new Date();

  return getLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));
};

const currency = (amount) =>
  amount == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(amount || 0));

const formatDate = (value) => {
  if (!value) return "-";

  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  );
};

const getAccountId = (account) =>
  account.DeliveryManID ??
  account.DeliveryManId ??
  account.deliveryManId ??
  account.id;

const getAccountName = (account) =>
  account.Name ??
  account.DeliveryManName ??
  account.DeliveryBoyName ??
  account.name ??
  "Unknown";

// =====================================================
// FINANCIAL REPORT MAPPING
// =====================================================

const summaryFields = [
  {
    label: "Total Cash Sales",
    key: "totalCashSales",
    description: "Cash collected in selected period",
    icon: Wallet,
    theme: "blue",
  },
  {
    label: "Total Cash Handover",
    key: "totalHandover",
    description: "Cash deposited in selected period",
    icon: HandCoins,
    theme: "green",
  },
  {
    label: "Total Remaining",
    key: "totalRemaining",
    description: "Cash sales minus cash handover",
    icon: Banknote,
    theme: "blue",
  },
];

const monetaryColumns = [
  { label: "Cash Sales", key: "TotalCashSales", total: "totalCashSales" },
  { label: "Cash Handover", key: "TotalHandover", total: "totalHandover" },
  { label: "Remaining", key: "Remaining", total: "totalRemaining" },
];

const reportNote =
  "Remaining = cash sales minus cash handover for the selected date. Handover uses the actual Handover Date and may include previous days' collections. This report does not show the delivery man's running account balance.";

const assertCompleteReport = (result) => {
  const rows = result.data || [];
  const s = result.summary;
  if (!s || rows.length !== Number(s.totalDays) || !rows.length) {
    throw new Error("Complete report data was not received.");
  }

  const paise = (value) => {
    if (value == null || !Number.isFinite(Number(value))) {
      throw new Error("Financial report is missing required values.");
    }
    const amount = Math.round(Number(value) * 100);
    if (!Number.isSafeInteger(amount)) {
      throw new Error("Financial amount exceeds safe range.");
    }
    return amount;
  };

  const start = Date.parse(result.filter.fromDate);
  const totals = Object.fromEntries(monetaryColumns.map((c) => [c.key, 0]));

  rows.forEach((row, index) => {
    const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
    const remaining = paise(row.TotalCashSales) - paise(row.TotalHandover);
    const status =
      remaining > 0 ? "Pending" : remaining < 0 ? "Excess Handover" : "Settled";
    if (
      row.ReportDate !== date ||
      paise(row.Remaining) !== remaining ||
      row.Status !== status
    ) {
      throw new Error(
        "Report changed during export. Please generate it again.",
      );
    }

    for (const key of Object.keys(totals)) {
      totals[key] += paise(row[key]);
      if (!Number.isSafeInteger(totals[key])) {
        throw new Error("Financial total exceeds safe range.");
      }
    }
  });

  if (monetaryColumns.some((c) => totals[c.key] !== paise(s[c.total]))) {
    throw new Error("Report totals changed during export. Please try again.");
  }
};

// =====================================================
// SUMMARY CARD
// =====================================================

const SummaryCard = ({ label, value, description, icon: Icon, theme }) => (
  <div
    className={`${styles.summaryCard} ${styles[`theme${theme[0].toUpperCase()}${theme.slice(1)}`]}`}
  >
    <div className={styles.summaryTop}>
      <span>{label}</span>

      <div className={styles.summaryIcon}>
        <Icon size={21} strokeWidth={1.8} />
      </div>
    </div>

    <h2>{value}</h2>

    <p>{description}</p>
  </div>
);

// =====================================================
// MAIN COMPONENT
// =====================================================

const DailyCashReport = () => {
  const dispatch = useDispatch();

  const { accounts, accountsLoading, accountsError, dailyReport } = useSelector(
    (state) => state.deliveryPassbook,
  );

  const {
    deliveryMan,
    summary,
    data,
    filter,
    pagination,
    loading,
    error,
    exportLoading,
    exportError,
  } = dailyReport;

  // ===================================================
  // LOCAL STATE
  // ===================================================

  const [deliveryManId, setDeliveryManId] = useState("");

  const [fromDate, setFromDate] = useState(getMonthStart());

  const [toDate, setToDate] = useState(getLocalDate());

  const [pageSize, setPageSize] = useState(30);

  const [search, setSearch] = useState("");

  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [validationError, setValidationError] = useState("");

  const dropdownRef = useRef(null);

  const requestRef = useRef(null);

  // ===================================================
  // INITIAL LOAD
  // ===================================================

  useEffect(() => {
    dispatch(fetchDeliveryCashAccounts());

    return () => {
      requestRef.current?.abort();
      dispatch(clearDailyCashReport());
    };
  }, [dispatch]);

  // ===================================================
  // CLOSE DROPDOWN OUTSIDE CLICK
  // ===================================================

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);

      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // ===================================================
  // DELIVERY MAN SEARCH
  // ===================================================

  const selectedAccount = useMemo(
    () =>
      accounts.find(
        (account) => String(getAccountId(account)) === String(deliveryManId),
      ),
    [accounts, deliveryManId],
  );

  const filteredAccounts = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return accounts.filter((account) => {
      const name = String(getAccountName(account)).toLowerCase();

      const area = String(account.Area || account.area || "").toLowerCase();

      const mobile = String(account.MobileNo || account.mobile || "");

      return (
        name.includes(keyword) ||
        area.includes(keyword) ||
        mobile.includes(keyword)
      );
    });
  }, [accounts, search]);

  // ===================================================
  // FETCH REPORT
  // ===================================================

  const requestReport = (params) => {
    requestRef.current?.abort();

    requestRef.current = dispatch(fetchDeliveryDailyCashReport(params));
  };

  const handleGenerateReport = (event) => {
    event?.preventDefault();

    setValidationError("");

    if (!deliveryManId) {
      setValidationError("Please select a delivery man.");
      return;
    }

    if (!fromDate || !toDate) {
      setValidationError("Please select both dates.");
      return;
    }

    if (fromDate > toDate) {
      setValidationError("From Date cannot be greater than To Date.");
      return;
    }

    const days = (Date.parse(toDate) - Date.parse(fromDate)) / 86400000 + 1;

    if (days > 3660) {
      setValidationError("Maximum date range is 3660 days.");
      return;
    }

    requestReport({
      deliveryManId,
      fromDate,
      toDate,
      page: 1,
      limit: pageSize,
    });
  };

  // ===================================================
  // DATE SHORTCUTS
  // ===================================================

  const handleQuickDate = (type) => {
    const today = new Date();

    let start = new Date(today);
    let end = new Date(today);

    switch (type) {
      case "today":
        break;

      case "yesterday":
        start.setDate(start.getDate() - 1);
        end = new Date(start);
        break;

      case "week":
        start.setDate(start.getDate() - 6);
        break;

      case "month":
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        break;

      case "lastMonth":
        start = new Date(today.getFullYear(), today.getMonth() - 1, 1);

        end = new Date(today.getFullYear(), today.getMonth(), 0);
        break;

      case "year":
        start = new Date(today.getFullYear(), 0, 1);
        break;

      default:
        return;
    }

    setFromDate(getLocalDate(start));
    setToDate(getLocalDate(end));
    setValidationError("");
  };

  // ===================================================
  // RESET
  // ===================================================

  const handleReset = () => {
    requestRef.current?.abort();

    setDeliveryManId("");
    setFromDate(getMonthStart());
    setToDate(getLocalDate());
    setPageSize(30);
    setSearch("");
    setDropdownOpen(false);
    setValidationError("");

    dispatch(clearDailyCashReport());
  };

  // ===================================================
  // PAGINATION
  // Uses applied filters, not unsubmitted inputs.
  // ===================================================

  const handlePageChange = (page) => {
    if (
      loading ||
      exportLoading ||
      page < 1 ||
      page > pagination.totalPages ||
      page === pagination.page
    ) {
      return;
    }

    requestReport({
      deliveryManId: filter.deliveryManId,
      fromDate: filter.fromDate,
      toDate: filter.toDate,
      page,
      limit: pagination.limit,
    });
  };

  const handleLimitChange = (event) => {
    const limit = Number(event.target.value);

    setPageSize(limit);

    if (!summary || loading) return;

    requestReport({
      deliveryManId: filter.deliveryManId,
      fromDate: filter.fromDate,
      toDate: filter.toDate,
      page: 1,
      limit,
    });
  };

  const visiblePages = useMemo(() => {
    const total = pagination.totalPages || 0;
    const current = pagination.page || 1;

    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    const pages = new Set([1, total, current - 1, current, current + 1]);

    if (current <= 3) {
      pages.add(2);
      pages.add(3);
      pages.add(4);
    }

    if (current >= total - 2) {
      pages.add(total - 3);
      pages.add(total - 2);
      pages.add(total - 1);
    }

    const sorted = [...pages]
      .filter((page) => page >= 1 && page <= total)
      .sort((a, b) => a - b);

    const result = [];

    sorted.forEach((page, index) => {
      if (index > 0 && page - sorted[index - 1] > 1) {
        result.push(`gap-${page}`);
      }

      result.push(page);
    });

    return result;
  }, [pagination.page, pagination.totalPages]);

  // ===================================================
  // EXCEL EXPORT
  // ===================================================

  const handleExcelExport = async () => {
    if (!summary || exportLoading || loading) return;

    setValidationError("");

    try {
      const result = await dispatch(
        fetchDailyCashReportExport({
          deliveryManId: filter.deliveryManId,
          fromDate: filter.fromDate,
          toDate: filter.toDate,
        }),
      ).unwrap();

      const reportSummary = result.summary || {};

      const reportName = result.deliveryMan?.Name || "Delivery Man";

      assertCompleteReport(result);

      const excelData = [
        ["THE HENS CO. ERP"],
        ["DAILY CASH REPORT"],
        ["Delivery Man", reportName],
        ["From Date", result.filter?.fromDate],
        ["To Date", result.filter?.toDate],
        [],
        ...summaryFields.map(({ label, key }) => [
          label,
          reportSummary[key] ?? "Unavailable",
        ]),
        [],
      ];
      const headerIndex = excelData.length;
      excelData.push(
        ["S.No.", "Date", ...monetaryColumns.map((c) => c.label), "Status"],
        ...result.data.map((row, index) => [
          index + 1,
          row.ReportDate,
          ...monetaryColumns.map((c) => Number(row[c.key])),
          row.Status,
        ]),
        [
          "Selected Period Total",
          "",
          ...monetaryColumns.map((c) => reportSummary[c.total]),
          "",
        ],
        [],
        [reportNote],
      );

      const worksheet = XLSX.utils.aoa_to_sheet(excelData);
      const lastCol = monetaryColumns.length + 2;
      worksheet["!cols"] = [
        { wch: 28 },
        { wch: 17 },
        ...monetaryColumns.map(() => ({ wch: 20 })),
        { wch: 26 },
      ];
      worksheet["!merges"] = [0, 1, excelData.length - 1].map((r) => ({
        s: { r, c: 0 },
        e: { r, c: lastCol },
      }));
      worksheet["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: headerIndex, c: 0 },
          e: { r: headerIndex + result.data.length, c: lastCol },
        }),
      };
      for (let r = 6; r < 6 + summaryFields.length; r++) {
        const cell = worksheet[XLSX.utils.encode_cell({ r, c: 1 })];
        if (cell?.t === "n") cell.z = "#,##0.00";
      }
      for (
        let r = headerIndex + 1;
        r <= headerIndex + result.data.length + 1;
        r++
      ) {
        for (let c = 2; c < lastCol; c++) {
          const cell = worksheet[XLSX.utils.encode_cell({ r, c })];
          if (cell?.t === "n") cell.z = "#,##0.00";
        }
      }

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(workbook, worksheet, "Daily Cash Report");

      const safeName = reportName.replace(/[^a-zA-Z0-9_-]/g, "_");

      XLSX.writeFile(
        workbook,
        `Daily_Cash_Report_${safeName}_${filter.fromDate}_${filter.toDate}.xlsx`,
      );
    } catch (err) {
      setValidationError(
        typeof err === "string" ? err : err?.message || "Excel export failed.",
      );
    }
  };

  // ===================================================
  // PRINT COMPLETE REPORT
  // ===================================================

  const handlePrint = async () => {
    if (!summary || loading || exportLoading) return;

    setValidationError("");

    // Open immediately to avoid popup blocking
    const printWindow = window.open("", "_blank", "width=1200,height=850");

    if (!printWindow) {
      setValidationError("Please allow popups to print the report.");
      return;
    }

    printWindow.opener = null;

    printWindow.document.write(`
    <html>
      <head>
        <title>Preparing Report...</title>
      </head>
      <body style="font-family:Arial;padding:40px;">
        <h2>Preparing Daily Cash Report...</h2>
        <p>Please wait while we load the complete report.</p>
      </body>
    </html>
  `);

    printWindow.document.close();

    // Prevent HTML injection from database values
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

    try {
      // Fetch complete report, not only current page
      const result = await dispatch(
        fetchDailyCashReportExport({
          deliveryManId: filter.deliveryManId,
          fromDate: filter.fromDate,
          toDate: filter.toDate,
        }),
      ).unwrap();

      const reportSummary = result.summary;
      const reportDeliveryMan = result.deliveryMan || {};
      const reportFilter = result.filter || filter;
      const reportData = result.data || [];

      assertCompleteReport(result);
      const money = (value) => escapeHtml(currency(value));
      const tableRows = reportData
        .map(
          (row, index) => `
        <tr>
          <td class="center">${index + 1}</td>
          <td>${escapeHtml(formatDate(row.ReportDate))}</td>
          ${monetaryColumns.map((c) => `<td class="right">${money(row[c.key])}</td>`).join("")}
          <td class="center">${escapeHtml(row.Status)}</td>
        </tr>
      `,
        )
        .join("");

      if (printWindow.closed) return;

      printWindow.document.open();

      printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <title>Daily Cash Report</title>

          <style>
            @page {
              size: A4 landscape;
              margin: 12mm;
            }

            * {
              box-sizing: border-box;
            }

            body {
              margin: 0;
              padding: 0;
              font-family: Arial, sans-serif;
              font-size: 11px;
              color: #1e293b;
              background: #ffffff;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }

            .report-header {
              text-align: center;
              border-bottom: 2px solid #23478c;
              padding-bottom: 15px;
              margin-bottom: 18px;
            }

            .company-name {
              font-size: 26px;
              font-weight: 800;
              color: #23478c;
              letter-spacing: 2px;
              margin: 0 0 6px;
            }

            .report-title {
              font-size: 18px;
              font-weight: 600;
              margin: 0 0 8px;
            }

            .subtitle {
              font-size: 12px;
              color: #64748b;
            }

            .details {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 12px;
              padding: 14px;
              border: 1px solid #dbe2ea;
              border-radius: 5px;
              margin-bottom: 15px;
              break-inside: avoid;
            }

            .detail-label {
              font-size: 10px;
              color: #64748b;
              margin-bottom: 5px;
            }

            .detail-value {
              font-size: 13px;
              font-weight: 700;
            }

            .summary {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 12px;
              margin-bottom: 15px;
              break-inside: avoid;
            }

            .summary-card {
              padding: 14px;
              border: 1px solid #dbe2ea;
              border-top: 3px solid #23478c;
              border-radius: 5px;
            }

            .summary-label {
              font-size: 11px;
              color: #64748b;
              margin-bottom: 8px;
            }

            .summary-value {
              font-size: 17px;
              font-weight: 700;
            }

            .section-title {
              font-size: 13px;
              font-weight: 700;
              background: #23478c;
              color: white;
              padding: 10px;
              break-after: avoid;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              font-size: 10px;
            }

            thead {
              display: table-header-group;
            }

            th {
              background: #eaf0f8;
              color: #23478c;
              padding: 6px 4px;
              border: 1px solid #cbd5e1;
              text-align: left;
            }

            td {
              padding: 6px 4px;
              border: 1px solid #dbe2ea;
            }

            tbody tr:nth-child(even) {
              background: #f8fafc;
            }

            tr {
              break-inside: avoid;
              page-break-inside: avoid;
            }

            tfoot {
              display: table-row-group;
              background: #eaf0f8;
              font-weight: 700;
            }

            .right {
              text-align: right;
              white-space: nowrap;
            }

            .center {
              text-align: center;
            }

            .bold {
              font-weight: 700;
            }

            .note {
              font-size: 10px;
              line-height: 1.6;
              color: #64748b;
              margin-top: 15px;
              padding: 10px;
              border: 1px solid #dbe2ea;
              break-inside: avoid;
            }

            .signatures {
              display: flex;
              justify-content: space-between;
              margin-top: 55px;
              margin-bottom: 20px;
              break-inside: avoid;
            }

            .signature {
              width: 25%;
              border-top: 1px solid #64748b;
              padding-top: 8px;
              text-align: center;
              font-size: 11px;
              font-weight: 600;
            }

            .footer {
              border-top: 1px solid #dbe2ea;
              padding-top: 10px;
              text-align: center;
              color: #64748b;
              font-size: 10px;
            }
          </style>
        </head>

        <body>

          <div class="report-header">
            <h1 class="company-name">
              THE HENS CO.
            </h1>

            <h2 class="report-title">
              Daily Cash Collection Report
            </h2>

            <div class="subtitle">
              ${escapeHtml(formatDate(reportFilter.fromDate))}
              to
              ${escapeHtml(formatDate(reportFilter.toDate))}
            </div>
          </div>

          <div class="details">

            <div>
              <div class="detail-label">
                Delivery Man
              </div>
              <div class="detail-value">
                ${escapeHtml(reportDeliveryMan.Name || "-")}
              </div>
            </div>

            <div>
              <div class="detail-label">Area</div>
              <div class="detail-value">
                ${escapeHtml(reportDeliveryMan.Area || "-")}
              </div>
            </div>

            <div>
              <div class="detail-label">
                Delivery Man ID
              </div>
              <div class="detail-value">
                ${escapeHtml(reportDeliveryMan.DeliveryManID || "-")}
              </div>
            </div>

          </div>

          <div class="summary">
            ${summaryFields
              .map(
                ({ label, key }) => `
              <div class="summary-card">
                <div class="summary-label">${escapeHtml(label)}</div>
                <div class="summary-value">${money(reportSummary[key])}</div>
              </div>
            `,
              )
              .join("")}
          </div>
          <div class="section-title">
            Daily Transaction Summary
          </div>

          <table>
            <thead>
              <tr>
                <th class="center">S.No.</th>
                <th>Date</th>
                ${monetaryColumns.map((c) => `<th class="right">${escapeHtml(c.label)}</th>`).join("")}
                <th class="center">Status</th>
              </tr>
            </thead>

            <tbody>
              ${tableRows}
            </tbody>

            <tfoot>
              <tr>
                <td colspan="2">
                  Selected Period Total
                </td>

                ${monetaryColumns.map((c) => `<td class="right">${money(reportSummary[c.total])}</td>`).join("")}
                <td></td>
              </tr>
            </tfoot>
          </table>

          <div class="note">
            <strong>Report Calculation:</strong>
            ${escapeHtml(reportNote)}
          </div>

          <div class="signatures">
            <div class="signature">Prepared By</div>
            <div class="signature">Verified By</div>
            <div class="signature">Authorized By</div>
          </div>

          <div class="footer">
            System Generated Report | The Hens Co. ERP
            <br />
            Generated On:
            ${escapeHtml(new Date().toLocaleString("en-IN"))}
          </div>

        </body>
      </html>
    `);

      printWindow.document.close();

      if (printWindow.document.fonts?.ready) {
        await printWindow.document.fonts.ready;
      }

      printWindow.requestAnimationFrame(() => {
        printWindow.requestAnimationFrame(() => {
          if (!printWindow.closed) {
            printWindow.focus();
            printWindow.print();
          }
        });
      });
    } catch (err) {
      if (!printWindow.closed) {
        printWindow.close();
      }

      setValidationError(
        typeof err === "string"
          ? err
          : err?.message || "Failed to print report.",
      );
    }
  };

  const hasReport = Boolean(summary);

  const firstRecord =
    data.length > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0;

  const lastRecord = data.length > 0 ? firstRecord + data.length - 1 : 0;

  const amountClass = (value) =>
    Number(value) > 0
      ? styles.amountPending
      : Number(value) < 0
        ? styles.amountExcess
        : styles.amountZero;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="d-flex">
      <UserSideBar />

      <div className={`flex-grow-1 ${styles.mainContent}`}>
        <UserNavbar />

        <div className={styles.page}>
          {/* PAGE HEADER */}

          <header className={styles.pageHeader}>
            <div className={styles.headingGroup}>
              <div className={styles.headingIcon}>
                <Wallet size={26} />
              </div>

              <div>
                <div className={styles.eyebrow}>CASH MANAGEMENT / REPORTS</div>

                <h1>Daily Cash Report</h1>

                <p>
                  Monitor delivery-wise cash collection, handover and daily cash
                  balances.
                </p>
              </div>
            </div>

            <div className={`${styles.headerActions} ${styles.noPrint}`}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnExcel}`}
                onClick={handleExcelExport}
                disabled={!hasReport || loading || exportLoading}
                title="Export complete report to Excel"
              >
                {exportLoading ? (
                  <Loader2 size={18} className={styles.spin} />
                ) : (
                  <FileSpreadsheet size={18} />
                )}

                {exportLoading ? "Exporting..." : "Export to Excel"}
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                onClick={handlePrint}
                disabled={!hasReport || loading || exportLoading}
                title="Print complete selected period report"
              >
                <Printer size={18} />
                Print Report
              </button>
            </div>
          </header>

          {/* FILTER SECTION */}

          <form
            className={styles.filterCard + " " + styles.noPrint}
            onSubmit={handleGenerateReport}
          >
            <div className={styles.sectionHeading}>
              <div>
                <h3>
                  <Filter size={17} />
                  Report Filters
                </h3>

                <p>Select a delivery man and reporting period.</p>
              </div>
            </div>

            <div className={styles.filterGrid}>
              {/* DELIVERY MAN */}

              <div className={styles.field}>
                <label id="dcr-delivery-label">
                  Delivery Man
                  <span>*</span>
                </label>

                <div className={styles.dropdown} ref={dropdownRef}>
                  <button
                    type="button"
                    className={styles.dropdownTrigger}
                    aria-labelledby="dcr-delivery-label"
                    aria-expanded={dropdownOpen}
                    onClick={() => {
                      setDropdownOpen(!dropdownOpen);
                      setSearch("");
                    }}
                  >
                    <UserRound size={17} />

                    <span>
                      {selectedAccount
                        ? getAccountName(selectedAccount)
                        : accountsLoading
                          ? "Loading delivery men..."
                          : "Select delivery man"}
                    </span>

                    <ChevronDown
                      size={16}
                      className={dropdownOpen ? styles.rotate : ""}
                    />
                  </button>

                  {dropdownOpen && (
                    <div className={styles.dropdownMenu}>
                      <div className={styles.searchBox}>
                        <Search size={16} />

                        <input
                          autoFocus
                          type="text"
                          placeholder="Search name, area..."
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                        />
                      </div>

                      <div className={styles.dropdownList}>
                        {accountsLoading ? (
                          <div className={styles.dropdownEmpty}>
                            Loading delivery men...
                          </div>
                        ) : filteredAccounts.length === 0 ? (
                          <div className={styles.dropdownEmpty}>
                            No delivery man found
                          </div>
                        ) : (
                          filteredAccounts.map((account) => {
                            const id = getAccountId(account);

                            const selected =
                              String(id) === String(deliveryManId);

                            return (
                              <button
                                type="button"
                                key={id}
                                className={`${styles.dropdownOption} ${
                                  selected ? styles.selected : ""
                                }`}
                                onClick={() => {
                                  setDeliveryManId(String(id));
                                  setDropdownOpen(false);
                                  setValidationError("");
                                }}
                              >
                                <div className={styles.avatar}>
                                  {getAccountName(account)
                                    .charAt(0)
                                    .toUpperCase()}
                                </div>

                                <div className={styles.optionInfo}>
                                  <strong>{getAccountName(account)}</strong>

                                  <small>
                                    {account.Area ||
                                      account.area ||
                                      "Delivery Man"}
                                  </small>
                                </div>

                                {selected && <CheckCircle2 size={17} />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* FROM DATE */}

              <div className={styles.field}>
                <label htmlFor="dcr-from-date">
                  From Date <span>*</span>
                </label>

                <input
                  id="dcr-from-date"
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                />
              </div>

              {/* TO DATE */}

              <div className={styles.field}>
                <label htmlFor="dcr-to-date">
                  To Date <span>*</span>
                </label>

                <input
                  id="dcr-to-date"
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </div>

              <div className={styles.filterActions}>
                <button
                  type="button"
                  className={styles.btn + " " + styles.btnOutline}
                  onClick={handleReset}
                  disabled={exportLoading}
                  title="Reset filters"
                >
                  <RefreshCw size={16} />
                  Reset
                </button>

                <button
                  type="submit"
                  className={styles.btn + " " + styles.btnPrimary}
                  disabled={loading || exportLoading}
                >
                  {loading ? (
                    <Loader2 size={17} className={styles.spin} />
                  ) : (
                    <Search size={17} />
                  )}

                  {loading ? "Loading..." : "Generate Report"}
                </button>
              </div>
            </div>

            {/* QUICK DATE FILTERS */}

            <div className={styles.quickFilters}>
              <span>
                <CalendarDays size={15} />
                Quick Select:
              </span>

              {[
                ["today", "Today"],
                ["yesterday", "Yesterday"],
                ["week", "Last 7 Days"],
                ["month", "This Month"],
                ["lastMonth", "Last Month"],
                ["year", "This Year"],
              ].map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleQuickDate(type)}
                >
                  {label}
                </button>
              ))}
            </div>
          </form>

          {/* ERROR MESSAGE */}

          {(validationError || error || accountsError || exportError) && (
            <div className={styles.error + " " + styles.noPrint} role="alert">
              <AlertCircle size={19} />

              <span>
                {validationError || error || accountsError || exportError}
              </span>

              {validationError && (
                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={() => setValidationError("")}
                >
                  <X size={17} />
                </button>
              )}
            </div>
          )}

          {/* INITIAL LOADING */}

          {loading && !hasReport && (
            <div className={styles.skeletonGrid}>
              {[1, 2, 3].map((item) => (
                <div className={styles.skeletonCard} key={item} />
              ))}
            </div>
          )}

          {/* EMPTY STATE */}

          {!hasReport && !loading && (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>
                <ClipboardList size={38} strokeWidth={1.4} />
              </div>

              <h2>Generate Daily Cash Report</h2>

              <p>
                Select a delivery man and date range to view daily cash sales,
                handovers and remaining amounts.
              </p>
            </div>
          )}

          {/* REPORT CONTENT */}

          {hasReport && (
            <div className={styles.reportContent} aria-busy={loading}>
              {/* DELIVERY MAN DETAILS */}

              <div className={styles.profileBar}>
                <div className={styles.profileLeft}>
                  <div className={styles.profileAvatar}>
                    {deliveryMan?.Name?.charAt(0) || "D"}
                  </div>

                  <div>
                    <h3>{deliveryMan?.Name}</h3>

                    <p>
                      ID: {deliveryMan?.DeliveryManID}
                      {" · "}
                      {deliveryMan?.Area || "Area not assigned"}
                      {deliveryMan?.MobileNo
                        ? ` · ${deliveryMan.MobileNo}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className={styles.reportPeriod}>
                  <CalendarDays size={19} />

                  <div>
                    <small>Reporting Period</small>

                    <strong>
                      {formatDate(filter.fromDate)}
                      {" - "}
                      {formatDate(filter.toDate)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* SUMMARY CARDS */}

              <div className={styles.summaryGrid}>
                {summaryFields.map(
                  ({ label, key, description, icon, theme }) => (
                    <SummaryCard
                      key={key}
                      label={label}
                      value={currency(summary[key])}
                      description={description}
                      icon={icon}
                      theme={theme}
                    />
                  ),
                )}
              </div>
              {/* TABLE SECTION */}

              <section className={styles.tableCard}>
                <div className={styles.tableHeader}>
                  <div>
                    <h3>Daily Transaction Summary</h3>

                    <p>Date-wise cash collection and handover</p>
                  </div>

                  <div className={styles.tableActions + " " + styles.noPrint}>
                    <button
                      className={styles.btn + " " + styles.btnExcel}
                      onClick={handleExcelExport}
                      disabled={exportLoading || loading}
                    >
                      {exportLoading ? (
                        <Loader2 size={17} className={styles.spin} />
                      ) : (
                        <FileSpreadsheet size={17} />
                      )}

                      {exportLoading ? "Exporting..." : "Export Excel"}
                    </button>

                    <button
                      className={styles.btn + " " + styles.btnOutline}
                      onClick={handlePrint}
                      disabled={loading || exportLoading}
                      title="Print complete selected period"
                    >
                      <Printer size={17} />
                      Print
                    </button>
                  </div>
                </div>

                {loading && <div className={styles.loadingBar} />}

                <div
                  className={`${styles.tableWrapper} ${
                    loading ? styles.tableLoading : ""
                  }`}
                >
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>S.No.</th>
                        <th>Date</th>
                        {monetaryColumns.map((c) => (
                          <th key={c.key} className={styles.alignRight}>
                            {c.label}
                          </th>
                        ))}
                        <th className={styles.alignCenter}>Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {data.length === 0 ? (
                        <tr>
                          <td
                            colSpan={monetaryColumns.length + 3}
                            className={styles.tableEmpty}
                          >
                            No report records found.
                          </td>
                        </tr>
                      ) : (
                        data.map((row, index) => (
                          <tr key={row.ReportDate}>
                            <td className={styles.rowNumber}>
                              {(pagination.page - 1) * pagination.limit +
                                index +
                                1}
                            </td>

                            <td>
                              <div className={styles.dateCell}>
                                <strong>{formatDate(row.ReportDate)}</strong>

                                <small>
                                  {new Date(
                                    `${row.ReportDate}T00:00:00`,
                                  ).toLocaleDateString("en-IN", {
                                    weekday: "long",
                                  })}
                                </small>
                              </div>
                            </td>

                            {monetaryColumns.map((c) => (
                              <td
                                key={c.key}
                                className={`${styles.alignRight} ${
                                  c.key === "TotalHandover"
                                    ? styles.handover
                                    : c.key === "Remaining"
                                      ? amountClass(row[c.key])
                                      : ""
                                }`}
                              >
                                {currency(row[c.key])}
                              </td>
                            ))}

                            <td className={styles.alignCenter}>
                              <span
                                className={`${styles.status} ${
                                  row.Status === "Pending"
                                    ? styles.statusPending
                                    : row.Status === "Excess Handover"
                                      ? styles.statusExcess
                                      : styles.statusSettled
                                }`}
                              >
                                <span />
                                {row.Status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>

                    <tfoot>
                      <tr>
                        <td colSpan={2}>Selected Period Total</td>

                        {monetaryColumns.map((c) => (
                          <td key={c.key} className={styles.alignRight}>
                            {currency(summary[c.total])}
                          </td>
                        ))}
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* PAGINATION */}

                <div className={styles.pagination + " " + styles.noPrint}>
                  <div className={styles.paginationInfo}>
                    Showing <strong>{firstRecord}</strong> to{" "}
                    <strong>{lastRecord}</strong> of{" "}
                    <strong>{pagination.totalRecords || 0}</strong> days
                  </div>

                  <div className={styles.paginationControls}>
                    <div className={styles.pageSize}>
                      <span>Rows:</span>

                      <select
                        value={pagination.limit || pageSize}
                        onChange={handleLimitChange}
                        disabled={loading || exportLoading}
                        aria-label="Rows per page"
                      >
                        {[15, 30, 50, 100].map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className={styles.pageButtons}>
                      <button
                        aria-label="First page"
                        disabled={
                          loading || exportLoading || pagination.page <= 1
                        }
                        onClick={() => handlePageChange(1)}
                      >
                        <ChevronsLeft size={16} />
                      </button>

                      <button
                        aria-label="Previous page"
                        disabled={
                          loading ||
                          exportLoading ||
                          !pagination.hasPreviousPage
                        }
                        onClick={() => handlePageChange(pagination.page - 1)}
                      >
                        <ChevronLeft size={16} />
                      </button>

                      {visiblePages.map((page) =>
                        typeof page === "string" ? (
                          <span className={styles.pageGap} key={page}>
                            ...
                          </span>
                        ) : (
                          <button
                            key={page}
                            disabled={loading}
                            aria-current={
                              pagination.page === page ? "page" : undefined
                            }
                            className={
                              pagination.page === page ? styles.activePage : ""
                            }
                            onClick={() => handlePageChange(page)}
                          >
                            {page}
                          </button>
                        ),
                      )}

                      <button
                        aria-label="Next page"
                        disabled={
                          loading || exportLoading || !pagination.hasNextPage
                        }
                        onClick={() => handlePageChange(pagination.page + 1)}
                      >
                        <ChevronRight size={16} />
                      </button>

                      <button
                        aria-label="Last page"
                        disabled={
                          loading || exportLoading || !pagination.hasNextPage
                        }
                        onClick={() => handlePageChange(pagination.totalPages)}
                      >
                        <ChevronsRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* INFORMATION NOTE */}

              <div className={styles.infoNote}>
                <AlertCircle size={18} />

                <div>
                  <strong>Report Calculation</strong>

                  <p>{reportNote}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DailyCashReport;
