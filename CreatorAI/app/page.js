import { Geist } from "next/font/google";
import "./landing.css";
import ParticleLanding from "@/components/landing/ParticleLanding";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export default function LandingPage() {
  return <ParticleLanding fontClassName={geist.variable} />;
}
