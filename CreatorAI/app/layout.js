import { Inter, Geist_Mono, Courier_Prime } from "next/font/google";
import "./globals.css";
import AuthProvider from "@/components/AuthProvider";
import ToastProvider from "@/components/ToastProvider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const courierPrime = Courier_Prime({
  variable: "--font-courier-prime",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata = {
  title: "CreatorAI — Create once. Publish everywhere.",
  description: "CreatorAI brings your ideas, scripts, footage, edits, and publishing into one creative workspace.",
  icons: {
    icon: [{ url: "/creatorai-mark.svg", type: "image/svg+xml" }],
    shortcut: "/creatorai-mark.svg",
    apple: "/creatorai-mark.svg",
  },
};

export const viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }) {
  // Always use the site-wide pure black dark theme across every route.
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function(){
                try {
                  document.documentElement.classList.add('dark');
                  localStorage.setItem('theme', 'dark');
                } catch(e) {}
              })();
            `
          }}
        />
      </head>
      <body className={`${inter.variable} ${geistMono.variable} ${courierPrime.variable} antialiased`}>
        <AuthProvider>
          <ToastProvider />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
