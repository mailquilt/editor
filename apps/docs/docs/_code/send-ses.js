import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import { renderText } from "@mailquilt/renderer";

import { fillMergeTags, fillTextMergeTags } from "./fill-merge-tags.js";
import { htmlFor } from "./render.js";

const ses = new SESv2Client({ region: process.env.AWS_REGION });

export const sendWithSes = async ({ email, from, subject, to, values }) =>
  ses.send(
    new SendEmailCommand({
      Content: {
        Simple: {
          Body: {
            Html: {
              Charset: "utf-8",
              Data: fillMergeTags(await htmlFor(email), values),
            },
            Text: {
              Charset: "utf-8",
              Data: fillTextMergeTags(renderText(email), values),
            },
          },
          Subject: {
            Charset: "utf-8",
            Data: fillTextMergeTags(subject, values),
          },
        },
      },
      Destination: { ToAddresses: [to] },
      FromEmailAddress: from,
    })
  );
