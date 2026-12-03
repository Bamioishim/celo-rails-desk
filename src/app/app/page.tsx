import type { Metadata } from "next";
import DeskApp from "@/components/desk-app";

export const metadata: Metadata = { title: "Your desk · Rails Desk" };

export default function Page() {
  return <DeskApp />;
}
