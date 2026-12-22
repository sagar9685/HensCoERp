const nodemailer = require("nodemailer");

const sendEmail = async ({ to, subject, html, attachments = [] }) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error("SMTP credentials are missing");
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const info = await transporter.sendMail({
    from: `"${process.env.MAIL_FROM_NAME || "The Hens Co ERP"}" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
    attachments,
  });

  console.log("Email sent:", info.messageId);

  return info;
};

module.exports = { sendEmail };
