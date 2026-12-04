import React from 'react';
import type { Metadata } from 'next';
import { ShieldCheck, Settings, Globe, Mail, Phone } from 'lucide-react';
import { LegalDocumentShell } from '@/components/public/LegalDocumentShell';

export const metadata: Metadata = {
  title: 'Cookie Policy | TrueDeal Real Estate',
  description:
    'Cookie Policy for TRUEDEAL explaining how cookies are used to improve your browsing experience, site preferences, and analytics.',
  alternates: {
    canonical: '/cookie-policy'
  }
};

const COOKIES_WE_SET = [
  {
    title: 'Forms related cookies',
    description:
      'When you submit data through a form such as those found on contact pages or comment forms, cookies may be set to remember your user details for future correspondence.'
  },
  {
    title: 'Site preferences cookies',
    description:
      'In order to provide you with a great experience on this site we provide the functionality to set your preferences for how this site runs when you use it. In order to remember your preferences we need to set cookies so that this information can be called whenever you interact with a page that is affected by your preferences.'
  }
];

const THIRD_PARTY_COOKIE_DETAILS = [
  'This site uses Google Analytics which is one of the most widespread and trusted analytics solutions on the web for helping us to understand how you use the site and ways that we can improve your experience. These cookies may track things such as how long you spend on the site and the pages that you visit so we can continue to produce engaging content. For more information on Google Analytics cookies, see the official Google Analytics page.',
  'From time to time we test new features and make subtle changes to the way that the site is delivered. When we are still testing new features these cookies may be used to ensure that you receive a consistent experience whilst on the site whilst ensuring we understand which optimisations our users appreciate the most.',
  "As we offer property advisory and real estate services it's important for us to understand statistics about how many of the visitors to our site take action or make an enquiry and as such this is the kind of data that these cookies will track. This is important to you as it means that we can accurately make business predictions that allow us to monitor our advertising and service costs to ensure the best possible experience.",
  'The Google AdSense service we use to serve advertising uses a DoubleClick cookie to serve more relevant ads across the web and limit the number of times that a given ad is shown to you. For more information on Google AdSense see the official Google AdSense privacy FAQ.',
  'We also use social media buttons and/or plugins on this site that allow you to connect with your social network in various ways. For these to work, social media platforms including WhatsApp, Facebook, Instagram, and LinkedIn may set cookies through our site which may be used to enhance your profile on their site or contribute to the data they hold for various purposes outlined in their respective privacy policies.'
];

const SECTION_LINKS = [
  { id: 'what-are-cookies', label: 'What Are Cookies' },
  { id: 'how-we-use-cookies', label: 'How We Use Cookies' },
  { id: 'disabling-cookies', label: 'Disabling Cookies' },
  { id: 'cookies-we-set', label: 'The Cookies We Set' },
  { id: 'third-party-cookies', label: 'Third Party Cookies' },
  { id: 'more-information', label: 'More Information' }
];

export default function CookiePolicyPage() {
  return (
    <LegalDocumentShell
      title="Cookie Policy"
      subtitle="This is the Cookie Policy for TRUEDEAL (ANV REEALTY), accessible from our website."
      badgeText="TRUEDEAL Transparency & Preferences"
      badgeIcon="cookie"
      activePath="/cookie-policy"
      sectionLinks={SECTION_LINKS}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <section id="what-are-cookies" className="scroll-mt-8 bg-zinc-50 border border-zinc-200/80 rounded-xl p-5 space-y-2.5">
          <h2 className="text-base font-bold tracking-tight text-zinc-950">
            What Are Cookies
          </h2>
          <p className="text-sm text-zinc-700 leading-relaxed">
            As is common practice with almost all professional websites this site uses cookies, which are tiny files that are downloaded to your computer, to improve your experience. This page describes what information they gather, how we use it and why we sometimes need to store these cookies. We will also share how you can prevent these cookies from being stored however this may downgrade or &apos;break&apos; certain elements of the site&apos;s functionality.
          </p>
          <p className="text-xs text-zinc-500">
            For more general information on cookies see the Wikipedia article on HTTP Cookies.
          </p>
        </section>

        <section id="how-we-use-cookies" className="scroll-mt-8 bg-zinc-50 border border-zinc-200/80 rounded-xl p-5 space-y-2.5">
          <h2 className="text-base font-bold tracking-tight text-zinc-950">
            How We Use Cookies
          </h2>
          <p className="text-sm text-zinc-700 leading-relaxed">
            We use cookies for a variety of reasons detailed below. Unfortunately in most cases there are no industry standard options for disabling cookies without completely disabling the functionality and features they add to this site. It is recommended that you leave on all cookies if you are not sure whether you need them or not in case they are used to provide a service that you use.
          </p>
        </section>

        <section id="disabling-cookies" className="scroll-mt-8 bg-zinc-50 border border-zinc-200/80 rounded-xl p-5 space-y-2.5">
          <h2 className="text-base font-bold tracking-tight text-zinc-950">
            Disabling Cookies
          </h2>
          <p className="text-sm text-zinc-700 leading-relaxed">
            You can prevent the setting of cookies by adjusting the settings on your browser (see your browser Help for how to do this). Be aware that disabling cookies will affect the functionality of this and many other websites that you visit. Disabling cookies will usually result in also disabling certain functionality and features of this site. Therefore it is recommended that you do not disable cookies.
          </p>
        </section>
      </div>

      <hr className="border-zinc-200" />

      <section id="cookies-we-set" className="scroll-mt-8 space-y-4">
        <div className="flex items-center gap-2.5 text-zinc-950">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-700 shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950">
            The Cookies We Set
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {COOKIES_WE_SET.map((cookie) => (
            <div
              key={cookie.title}
              className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-5 space-y-2"
            >
              <h3 className="text-sm font-bold text-zinc-900">{cookie.title}</h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{cookie.description}</p>
            </div>
          ))}
        </div>
      </section>

      <hr className="border-zinc-200" />

      <section id="third-party-cookies" className="scroll-mt-8 space-y-4">
        <div className="flex items-center gap-2.5 text-zinc-950">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-700 shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950">
            Third Party Cookies
          </h2>
        </div>

        <p>
          In some special cases we also use cookies provided by trusted third parties. The following section details which third party cookies you might encounter through this site.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {THIRD_PARTY_COOKIE_DETAILS.map((detail, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 bg-zinc-50 border border-zinc-200/80 rounded-xl p-4"
            >
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-1" />
              <span className="text-zinc-700 text-sm leading-relaxed">{detail}</span>
            </div>
          ))}
        </div>
      </section>

      <hr className="border-zinc-200" />

      <section id="more-information" className="scroll-mt-8 space-y-3">
        <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950">
          More Information
        </h2>
        <p>
          Hopefully that has clarified things for you and as was previously mentioned if there is something that you aren&apos;t sure whether you need or not it&apos;s usually safer to leave cookies enabled in case it does interact with one of the features you use on our site.
        </p>
        <p>
          However if you are still looking for more information then you can contact us through one of our preferred contact methods:
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href="mailto:leads@anvrealty.com"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs sm:text-sm font-semibold transition border border-zinc-200"
          >
            <Mail className="w-4 h-4 text-amber-600" />
            <span>Email: leads@anvrealty.com</span>
          </a>
          <a
            href="tel:+919373020701"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs sm:text-sm font-semibold transition border border-zinc-200"
          >
            <Phone className="w-4 h-4 text-amber-600" />
            <span>+91 93730 20701</span>
          </a>
        </div>
      </section>
    </LegalDocumentShell>
  );
}
