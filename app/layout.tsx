import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Header from "./components/header";
import Footer from "./components/footer";
import { CartProvider } from "./context/CartContext";
import ChatbotWidget from "./components/ChatbotWidget";
import BlackFridayPopup from "./components/BlackFridayPopup";
import HolidayPopup from "./components/HolidayPopup";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Zoiko Mobile UK | Fast, Reliable Mobile Network",
  description: "Unlimited data, unlimited calls, and roaming free in 30+ countries.",
  verification: {
    google: "9m2TWbQDHstWmpR7D5f9LWcq-t_AF7vB7XeZ7DsXPJY",
  },
  openGraph: {
    title: "Zoiko Mobile UK | Fast, Reliable Mobile Network",
    description: "Unlimited data, unlimited calls, and roaming free in 30+ countries.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Zoiko Mobile UK | Fast, Reliable Mobile Network",
    description: "Unlimited data, unlimited calls, and roaming free in 30+ countries.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <CartProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <ChatbotWidget />
          <BlackFridayPopup />
          <HolidayPopup />
        </CartProvider>
      </body>
    </html>
  );
}
