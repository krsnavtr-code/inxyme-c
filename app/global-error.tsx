"use client";

import { useEffect } from "react";

export default function GlobalError() {
  useEffect(() => {
    window.location.replace("https://www.inxyme.com/courses");
  }, []);

  return (
    <html>
      <body></body>
    </html>
  );
}
