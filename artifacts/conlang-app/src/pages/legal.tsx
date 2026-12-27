import { Link } from "wouter";
import { Layout } from "@/components/layout";

const UPDATED = "26 December 2026";
const EMAIL = "fiolingo.dense598@dralias.com";

function Doc({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Layout>
      <article className="mx-auto max-w-2xl space-y-5 text-sm leading-7 [&_h2]:mt-8 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <h1 className="font-serif text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">Last updated {UPDATED}. Fiolingo is a hobby project run by Liam Nyéki, a private individual in Belgium (not a company). He is the person responsible for the data described here and can be reached by email at the address at the bottom of this page. This page is written in plain language and is not legal advice.</p>
        {children}
        <p className="pt-4 text-muted-foreground">
          Questions, requests or reports: <a className="text-primary underline" href={`mailto:${EMAIL}`}>{EMAIL}</a>. See also the{" "}
          <Link href={title === "Privacy" ? "/terms" : "/privacy"} className="text-primary underline">{title === "Privacy" ? "terms of use" : "privacy notice"}</Link>.
        </p>
      </article>
    </Layout>
  );
}

export function PrivacyPage() {
  return (
    <Doc title="Privacy">
      <h2>What Fiolingo stores</h2>
      <ul>
        <li><strong>Your sign-in profile.</strong> When you sign in with GitHub or Google, we receive your name, email address and profile picture from that provider. We never see your password.</li>
        <li><strong>What you create.</strong> Languages, questions, reference texts, vocabulary, writing-system characters, lessons, library items, and files you upload (images, audio, fonts, PDFs).</li>
        <li><strong>Your progress.</strong> Review history, streaks, daily goals, XP and badges.</li>
        <li><strong>Email preferences.</strong> If you turn on the weekly summary, we use your sign-in email address to send it through our email provider, and keep your time zone and the date of the last email. Every email has an unsubscribe link.</li>
        <li><strong>Social features.</strong> Your friend code, friend requests and friendships, and your privacy choices.</li>
        <li><strong>A session cookie</strong> that keeps you signed in. There are no advertising or analytics cookies and no trackers.</li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li>Everything is private by default. A language is visible to others only if you make it public, share it with friends, or share its link.</li>
        <li>Your public profile is optional. In Settings you choose whether it exists, whether friends may send requests, and whether your activity is shared.</li>
        <li>Anyone who copies one of your public or friend-shared languages gets a copy of its content. They do not get your progress.</li>
      </ul>

      <h2>AI features</h2>
      <p>AI help is off until you add your own API key in Settings. The key is kept only in your browser and is sent with each AI request; it is not stored on our server. When you use AI help, the text needed for that request (for example, reference text or question titles) is sent to the provider you chose. That provider's terms apply, and free plans often allow the provider to use requests to improve its models. Check them before you use a key.</p>

      <h2>Where it lives</h2>
      <p>The app runs on Render (Frankfurt, Germany) and the database on Neon (Frankfurt, Germany). Both act as our processors. Sign-in is handled through GitHub or Google.</p>

      <h2>Your rights</h2>
      <ul>
        <li><strong>Export:</strong> Settings &rarr; Your data &rarr; download a backup of your content.</li>
        <li><strong>Delete:</strong> Settings &rarr; Delete account removes your account, languages, questions, files and progress.</li>
        <li><strong>Fix, ask or object:</strong> email the address below. Under the GDPR you may also complain to the Belgian Data Protection Authority.</li>
      </ul>
      <p>We keep your data for as long as your account exists. Backups held by the hosting providers can take a short while to expire after a deletion.</p>

      <h2>Children</h2>
      <p>Fiolingo is not meant for children under 13, and we ask anyone under 16 to use it only with a parent&rsquo;s agreement.</p>
    </Doc>
  );
}

export function TermsPage() {
  return (
    <Doc title="Terms of use">
      <h2>The service</h2>
      <p>Fiolingo is a free hobby project for practising languages, including constructed ones. It comes without any promises: it may change, be limited or go offline, and free hosting can be slow to wake up. Keep a backup of what matters to you (Settings &rarr; Your data).</p>

      <h2>Your content</h2>
      <ul>
        <li>You own what you create. You give Fiolingo permission to store it and to show it to the people you choose (for example when a language is public or shared with friends, including letting them copy it).</li>
        <li>Only upload or share what you have the right to. Do not upload other people&rsquo;s copyrighted books, audio or fonts to a public language.</li>
        <li>Do not upload anything illegal, harmful or hateful, or content that targets or harasses people. Do not try to break, overload or scrape the service.</li>
      </ul>

      <h2>Moderation</h2>
      <p>Public languages can be reported by email (address below). We may remove content or accounts that break these terms or the law, and may do so without notice when needed.</p>

      <h2>No warranty</h2>
      <p>The service is provided &ldquo;as is&rdquo;. To the extent the law allows, we are not liable for lost data or other damage from using it. Nothing here limits rights you have under mandatory law.</p>

      <h2>Changes</h2>
      <p>These terms may change; the date above shows the latest version. Using Fiolingo after a change means you accept it. Belgian law applies.</p>
    </Doc>
  );
}
