"use client";

import { useEffect } from "react";

export default function Error() {
  useEffect(() => {
    window.location.replace("https://www.inxyme.com/courses");
  }, []);

  return null;
}
