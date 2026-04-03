"use client";

import { motion } from "framer-motion";

export const RadarGrid = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[32px]">
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(160,255,216,0.08),transparent_42%)]" />
    <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:48px_48px]" />
    <motion.div
      className="absolute left-0 right-0 top-0 h-48 bg-[linear-gradient(180deg,rgba(160,255,216,0.22),transparent)]"
      animate={{ y: ["-15%", "120%"] }}
      transition={{ duration: 7, repeat: Infinity, ease: "linear" }}
    />
  </div>
);
