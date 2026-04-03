"use client";

import { motion } from "framer-motion";

export const FloatingSignal = ({
  delay = 0,
}: {
  delay?: number;
}) => (
  <motion.div
    className="absolute h-32 w-32 rounded-full border border-[color:rgba(160,255,216,0.22)]"
    animate={{
      scale: [0.9, 1.15, 0.92],
      opacity: [0.15, 0.45, 0.15],
    }}
    transition={{
      duration: 5.5,
      repeat: Infinity,
      ease: "easeInOut",
      delay,
    }}
  />
);
