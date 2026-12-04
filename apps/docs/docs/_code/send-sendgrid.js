import { renderText } from "@mailquilt/renderer";
import sgMail from "@sendgrid/mail";

import { fillMergeTags, fillTextMergeTags } from "./fill-merge-tags.js";
import { htmlFor } from "./render.js";

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

export const sendWithSendGrid = async ({ email, from, subject, to, values }) =>
  sgMail.send({
    from,
    html: fillMergeTags(await htmlFor(email), values),
    subject: fillTextMergeTags(subject, values),
    text: fillTextMergeTags(renderText(email), values),
    to,
  });
