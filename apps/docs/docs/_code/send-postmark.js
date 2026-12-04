import { renderText } from "@mailquilt/renderer";
import { ServerClient } from "postmark";

import { fillMergeTags, fillTextMergeTags } from "./fill-merge-tags.js";
import { htmlFor } from "./render.js";

const postmark = new ServerClient(process.env.POSTMARK_SERVER_TOKEN);

export const sendWithPostmark = async ({ email, from, subject, to, values }) =>
  postmark.sendEmail({
    From: from,
    HtmlBody: fillMergeTags(await htmlFor(email), values),
    Subject: fillTextMergeTags(subject, values),
    TextBody: fillTextMergeTags(renderText(email), values),
    To: to,
  });
