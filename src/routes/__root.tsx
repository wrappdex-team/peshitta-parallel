import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { NativeShell, ThemeColor } from "@/components/device-shell";
import { FirstRunIntro } from "@/components/first-run";
import { GospelOffer } from "@/components/gospel-declaration";
import { ReaderCache } from "@/components/reader-cache";
import { ShroudLayer } from "@/components/shroud-veil";
import { SiteReader } from "@/components/site-reader";
import appCss from "../styles.css?url";

import { SITE_DESCRIPTION, SITE_NAME, SITE_ORIGIN } from "@/lib/site";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: SITE_NAME },
      { name: "description", content: SITE_DESCRIPTION },
      { name: "application-name", content: "Injeel / Good News" },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { name: "theme-color", content: "#f3efe4" },
    ],
    links: [
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.__injeelInstallPrompt=window.__injeelInstallPrompt||null;if(!window.__injeelInstallBound){window.__injeelInstallBound=1;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__injeelInstallPrompt=e;});}",
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var p=JSON.parse(localStorage.getItem('peshitta-parallel')||'{}');if(p.theme==='night')document.documentElement.dataset.theme='night';if(p.shroudOn===true)document.documentElement.dataset.shroud='on'}catch(e){}try{var h=JSON.parse(localStorage.getItem('injeel-help')||'{}');document.documentElement.dataset.help=h.mode==='off'?'off':'on'}catch(e){document.documentElement.dataset.help='on'}",
          }}
        />
        <PreviewHostBridge />
        <ThemeColor />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  name: SITE_NAME,
                  url: `${SITE_ORIGIN}/`,
                  description: SITE_DESCRIPTION,
                  inLanguage: ["en", "syr", "ar", "fr", "ru", "es", "zh", "de", "ja"],
                },
                {
                  "@type": "WebApplication",
                  name: SITE_NAME,
                  url: `${SITE_ORIGIN}/`,
                  applicationCategory: "EducationalApplication",
                  operatingSystem: "Any",
                  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
                  description: SITE_DESCRIPTION,
                },
                {
                  "@type": "Book",
                  name: "Peshitta New Testament",
                  alternateName: "Injeel",
                  url: `${SITE_ORIGIN}/`,
                  inLanguage: "syr",
                  isAccessibleForFree: true,
                  description: SITE_DESCRIPTION,
                },
              ],
            }),
          }}
        />
        <NativeShell />
        <ReaderCache />
        <AuthProvider>
          <div className="app-root">
            <ShroudLayer />
            <Outlet />
            <SiteReader />
            <GospelOffer />
            <FirstRunIntro />
          </div>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
