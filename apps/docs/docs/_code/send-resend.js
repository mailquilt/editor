import { renderText } from "@mailquilt/renderer";
import { Resend } from "resend";

import { fillMergeTags, fillTextMergeTags } from "./fill-merge-tags.js";
import { htmlFor } from "./render.js";

const resend = new Resend(process.env.RESEND_API_KEY);

export const sendWithResend = async ({ email, from, subject, to, values }) => {
  const { data, error } = await resend.emails.send({
    from,
    html: fillMergeTags(await htmlFor(email), values),
    subject: fillTextMergeTags(subject, values),
    text: fillTextMergeTags(renderText(email), values),
    to,
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
};
