import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { RenderedMail } from "@tilde/email";

export interface MailSender {
  send(mail: RenderedMail): Promise<string>;
}

export class SesMailSender implements MailSender {
  private readonly client: SESv2Client;

  constructor(
    region: string,
    private readonly configurationSetName: string,
  ) {
    this.client = new SESv2Client({ region });
  }

  async send(mail: RenderedMail) {
    const response = await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: `${mail.from.name} <${mail.from.email}>`,
        ...(mail.replyTo ? { ReplyToAddresses: [mail.replyTo] } : {}),
        Destination: { ToAddresses: [mail.to] },
        ConfigurationSetName: this.configurationSetName,
        EmailTags: [{ Name: "category", Value: mail.category }],
        Content: {
          Simple: {
            Subject: { Data: mail.subject, Charset: "UTF-8" },
            Body: {
              Text: { Data: mail.text, Charset: "UTF-8" },
              Html: { Data: mail.html, Charset: "UTF-8" },
            },
            Headers: Object.entries(mail.headers).map(([Name, Value]) => ({ Name, Value })),
          },
        },
      }),
    );
    if (!response.MessageId) throw new Error("SES did not return a message ID");
    return response.MessageId;
  }
}
