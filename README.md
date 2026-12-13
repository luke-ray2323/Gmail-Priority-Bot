# Gmail Priority Bot

Automatically labels and archives Gmail based on priority. It runs in Google Apps Script, so your computer can be off.

**[Download the bot ZIP](./Gmail-Priority-Bot-v5.zip)**

| Priority | What happens |
| --- | --- |
| 1 | Stays in your inbox until you read it. |
| 2 | Stays in your inbox for 24 hours, then gets labeled and archived. |
| 3 | Gets labeled and archived on the next eligible run. |

The bot never deletes mail. It leaves unsure, starred, snoozed, and Gmail-important messages alone.

## Try it first

1. Download and extract the ZIP. Open [Google Apps Script](https://script.google.com/create) and sign in to the Gmail account you want to sort. Don't paste your email or password into the code.
2. Paste `Code.gs.txt` into `Code.gs`. Change the label names near the top to match your Gmail labels exactly.
3. In **Project Settings**, turn on **Show "appsscript.json" manifest file in editor**. Replace its contents with `appsscript.readonly.json` and save.
4. Select **dryRun → Run**. Approve read-only Gmail access and check the **Execution log**. Nothing in Gmail changes.

## Turn it on or off

Once the preview looks right, repeat the setup in a new private project using `appsscript.json` instead. Under **Project Settings → Script properties**, set `LIVE_APPROVAL` to `ENABLE LIVE ARCHIVING`, then run `enableLiveAfterApproval`. The timer handles new mail. To stop it, run `disableBot`.

Optional: Add sender emails to `personalAddresses` or `managerAddresses` in your private copy only.
