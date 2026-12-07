import React from 'react';
import { motion } from 'motion/react';
import type { Language, SalaryStatus } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';

interface SalaryStampProps {
  status: SalaryStatus;
  lang: Language;
  animateThump?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const STAMP_STYLE: Record<SalaryStatus, { colorClass: string; tilt: string }> = {
  not_paid: {
    colorClass: 'text-warning-red border-warning-red bg-warning-red/8',
    tilt: '-rotate-3',
  },
  paid_late: {
    colorClass: 'text-warning-red border-warning-red bg-warning-red/8',
    tilt: 'rotate-2',
  },
  paid_less: {
    colorClass: 'text-warning-red border-warning-red bg-warning-red/8',
    tilt: '-rotate-2',
  },
  paid: {
    colorClass: 'text-nigeria-green border-nigeria-green bg-nigeria-green/10 dark:text-[#34D399] dark:border-[#34D399]',
    tilt: 'rotate-2',
  },
};

export const SalaryStamp: React.FC<SalaryStampProps> = ({
  status,
  lang,
  animateThump = false,
  size = 'md',
  className = '',
}) => {
  const dict = getDictionary(lang);
  const label = dict.salary[status];
  const style = STAMP_STYLE[status];

  const sizeClass = size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-xs sm:text-sm px-2.5 py-1';

  if (animateThump) {
    return (
      <motion.span
        initial={{ scale: 1.32, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
        className={`rubber-stamp ${style.colorClass} ${style.tilt} ${sizeClass} ${className}`}
      >
        {label}
      </motion.span>
    );
  }

  return (
    <span className={`rubber-stamp ${style.colorClass} ${style.tilt} ${sizeClass} ${className}`}>
      {label}
    </span>
  );
};
