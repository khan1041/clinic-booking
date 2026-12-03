

import nodemailer from "nodemailer";

interface BookingMailPayload {
  to: string;
  patientName: string;
  serviceName: string;
  preferredDate: string;
  status: "confirmed" | "cancelled";
  serialNumber?: string | null;
  reportingTime?: string | null;
}

export async function sendBookingStatusEmail(
  payload: BookingMailPayload
): Promise<void> {
  const subject =
    payload.status === "confirmed"
      ? `Booking Confirmed - Serial #${payload.serialNumber ?? "N/A"}`
      : `Booking Cancelled - ${payload.serviceName}`;

  const textBody =
    payload.status === "confirmed"
      ? [
          `Dear ${payload.patientName},`,
          ``,
          `Your clinic appointment has been confirmed.`,
          `Serial Number: ${payload.serialNumber ?? "N/A"}`,
          `Service: ${payload.serviceName}`,
          `Date: ${payload.preferredDate}`,
          `Reporting Time (When to arrive): ${
            payload.reportingTime ?? "Will be announced by the clinic"
          }`,
        ].join("\n")
      : [
          `Dear ${payload.patientName},`,
          ``,
          `We are sorry to inform you that your appointment request has been cancelled by the admin.`,
          `Service: ${payload.serviceName}`,
          `Date: ${payload.preferredDate}`,
          payload.serialNumber ? `Serial Number: ${payload.serialNumber}` : "",
        ]
          .filter(Boolean)
          .join("\n");

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user || "no-reply@clinic.local";

  if (!host || !user || !pass) {
    console.log("[MAIL PREVIEW - SMTP NOT SET]", {
      to: payload.to,
      subject,
      textBody,
    });
    return;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: payload.to,
    subject,
    text: textBody,
  });
}