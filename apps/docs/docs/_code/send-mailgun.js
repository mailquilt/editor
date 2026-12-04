import { renderText } from "@mailquilt/renderer";
import FormData from "form-data";
import Mailgun from "mailgun.js";

import { fillMergeTags, fillTextMergeTags } from "./fill-merge-tags.js";
import { htmlFor } from "./render.js";

const mailgun = new Mailgun(FormData);
const mg = mailgun.client({
  key: process.env.MAILGUN_API_KEY,
  username: "api",
});

export const sendWithMailgun = async ({ email, from, subject, to, values }) =>
  mg.messages.create(process.env.MAILGUN_DOMAIN, {
    from,
    html: fillMergeTags(await htmlFor(email), values),
    subject: fillTextMergeTags(subject, values),
    text: fillTextMergeTags(renderText(email), values),
    to: [to],
  });
