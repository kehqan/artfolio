// The admin opens on Today. The old all-in-one admin page is gone: its
// parts now live in People, Works, Open calls and Site.
import { redirect } from "next/navigation";

export default function AdminPage() {
  redirect("/admin/today");
}
