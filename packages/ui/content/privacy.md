---
title: Privacy
updated: 2026-12-22
---

These sites are run by Brian Lusina as personal sites: [brianlusina.com](https://brianlusina.com/), [folio.brianlusina.com](https://folio.brianlusina.com/) and [blog.brianlusina.com](https://blog.brianlusina.com/). This page says what they collect, why, and how to change your mind. To ask a question, or to ask for something about you to be removed, use the [contact form](https://brianlusina.com/contact).

## Visit counts

Every site uses [Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy) to count visits and see which pages are read. It sets no cookies and doesn't identify you: visits are counted from a hash of the request that changes every day.

## Errors and page speed

Errors and page-speed measurements are sent to Sentry, so I can find and fix problems. They carry no cookies and nothing that identifies you.

## Google Analytics

On brianlusina.com and folio.brianlusina.com, Google Analytics 4 loads only after you choose **Accept** on the cookie banner. Until then, and if you choose **Decline**, nothing is sent to Google.

Once you accept, Google Analytics sets `_ga` cookies on `.brianlusina.com` to tell visits apart, and records the pages you read and a few events, such as sending the contact form or following a link to another site. Google keeps this data for the retention period set on the Analytics property, at most 14 months. Google Signals is off, so it isn't linked to your Google account for advertising.

The blog doesn't have the cookie banner yet: it loads Google Analytics (through Firebase) without asking. It will adopt the same banner.

## Cookies

| Cookie | What it's for | How long |
| --- | --- | --- |
| `consent` | Remembers whether you accepted or declined analytics cookies | 1 year |
| `theme` | Remembers whether you chose the light or dark theme | 1 year |
| `site` | Only on preview deployments: remembers which site a preview shows | Until you close the browser |
| `_ga`, `_ga_*` | Google Analytics: on brianlusina.com and folio.brianlusina.com only after you accept; on the blog, without asking (see above) | Up to 2 years, as Google sets them |

## Changing your mind

While brianlusina.com and folio.brianlusina.com offer Google Analytics, every page has **Cookie settings** at the bottom, whether you accepted, declined or haven't chosen yet. Choose it to see the banner again. If brianlusina.com or folio.brianlusina.com has no **Cookie settings** button, it doesn't offer Google Analytics at the moment, so nothing is sent to Google. The blog is different, as described above. Declining after you accepted stops Google Analytics and removes its cookies.

## The contact form

The contact form sends your name, email address, subject, message and the site you sent it from to Brian's inbox, through [Resend](https://resend.com/legal/privacy-policy). Your email address is used only to reply.

[Cloudflare Turnstile](https://www.cloudflare.com/turnstile-privacy-policy/) checks that the form is sent by a person. To stop the form being flooded, your IP address is counted for 10 minutes. In [Upstash](https://upstash.com/trust/privacy.pdf), the count is deleted when the 10 minutes are up. If Upstash can't be reached, the count is kept in the server's memory instead. It stops counting after 10 minutes, but it is only cleared by a later request to the form, or when the server restarts.

## The newsletter

If you subscribe to the blog's newsletter, your email address is kept in a [Resend](https://resend.com/legal/privacy-policy) audience until you unsubscribe or ask for it to be removed.

## Hosting

The sites are hosted on [Vercel](https://vercel.com/legal/privacy-policy), which keeps short-lived request logs, including IP addresses, to run and protect the service.
