import { useEffect, useRef, useState } from 'react';

interface CountNumberInputProps {
  id: string;
  value: number;
  max?: number;
  onValueChange: (val: number) => void;
  className?: string;
}

/**
 * Numeric integer input that selects on focus and replaces a leading "0"
 * when the user types the first digit instead of appending beside it.
 */
export function CountNumberInput({
  id,
  value,
  max = 1000,
  onValueChange,
  className,
}: CountNumberInputProps) {
  const [rawText, setRawText] = useState(() => String(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setRawText(String(value));
    } else if (value === 0 && rawText !== '' && rawText !== '0') {
      setRawText('0');
    }
  }, [value, rawText]);

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={rawText}
      onFocus={(e) => {
        isFocusedRef.current = true;
        e.currentTarget.select();
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        setRawText(String(value));
      }}
      onChange={(e) => {
        let digits = e.target.value.replace(/\D/g, '');
        if (digits === '') {
          setRawText('');
          onValueChange(0);
          return;
        }
        if (
          rawText === '0' &&
          digits.length === 2 &&
          (digits[0] === '0' || digits[1] === '0')
        ) {
          digits = digits[0] === '0' ? digits.slice(1) : digits[0];
        } else {
          digits = digits.replace(/^0+(?=\d)/, '');
        }
        const clamped = Math.min(max, Math.max(0, Number(digits)));
        setRawText(String(clamped));
        onValueChange(clamped);
      }}
      className={className}
    />
  );
}
