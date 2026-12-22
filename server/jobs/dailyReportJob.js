const cron = require("node-cron");
const { sendDailyReport } = require("../services/dailyReportService");

let isRunning = false;
let scheduledTask = null;

const startDailyReportJob = () => {
  if (scheduledTask) return;

  if (process.env.DAILY_REPORT_ENABLED !== "true") {
    console.log("Daily Report Automation is disabled");
    return;
  }

  const schedule = process.env.DAILY_REPORT_CRON || "0 17 * * *";

  const timezone = process.env.DAILY_REPORT_TIMEZONE || "Asia/Kolkata";

  if (!cron.validate(schedule)) {
    console.error("Invalid Daily Report Cron Schedule");
    return;
  }

  scheduledTask = cron.schedule(
    schedule,

    async () => {
      if (isRunning) {
        console.log("Daily report is already running");
        return;
      }

      isRunning = true;

      try {
        console.log("Daily Report Automation Started");

        const result = await sendDailyReport();

        console.log(
          result.success
            ? "Daily Report Sent Successfully"
            : "Daily Report Partially Failed",
          result,
        );
      } catch (error) {
        console.error("Daily Report Automation Failed:", error.message);
      } finally {
        isRunning = false;
      }
    },

    {
      timezone,
    },
  );

  console.log("Daily Report Automation Active");
  console.log("Schedule:", schedule);
  console.log("Timezone:", timezone);
};

module.exports = { startDailyReportJob };
