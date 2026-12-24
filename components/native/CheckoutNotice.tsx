"use client";

import { useEffect, useState } from "react";

// Shown only when a checkout failure sent the visitor back with
// ?checkout=unavailable. No claims beyond the plain notice.
export default function CheckoutNotice({ message }: { message: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setShow(params.get("checkout") === "unavailable");
  }, []);
  if (!show) return null;
  return (
    <p className="checkout-notice" role="status">
      {message}
    </p>
  );
}
