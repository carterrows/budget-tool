import type { Metadata, Viewport } from "next";
import RegisterWorker from "@/components/RegisterWorker";
import "./globals.css";

export const ensureStatic = "prefetch";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fcf8f4",
};
export const metadata: Metadata = {
  applicationName: "Budget",
  title: "Budget",
  description: "Your monthly budget planner",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Budget" },
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(()=>{let p;try{p=localStorage.getItem('budget-theme')}catch{}const t=p==='dark'||p==='light'?p:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;document.querySelector('meta[name=theme-color]')?.setAttribute('content',t==='dark'?'#191311':'#fcf8f4')})()`,
          }}
        />
      </head>
      <body>
        <RegisterWorker />
        {children}
      </body>
    </html>
  );
}
