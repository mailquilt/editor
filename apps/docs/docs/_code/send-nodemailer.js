import { renderText } from "@mailquilt/renderer";
import nodemailer from "nodemailer";

import { fillMergeTags, fillTextMergeTags } from "./fill-merge-tags.js";
import { htmlFor } from "./render.js";

const transport = nodemailer.createTransport({
  auth: {
    pass: process.env.SMTP_PASS,
    user: process.env.SMTP_USER,
  },
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  requireTLS: true,
});

export const sendWithNodemailer = async ({
  email,
  from,
  subject,
  to,
  values,
}) =>
  transport.sendMail({
    from,
    html: fillMergeTags(await htmlFor(email), values),
    subject: fillTextMergeTags(subject, values),
    text: fillTextMergeTags(renderText(email), values),
    to,
  });
