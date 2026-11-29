import { forwardRef, useEffect, useRef } from 'react';

// R21 (2026-11-29): a date field the screen never rewrites while it is being
// typed. A controlled <input type="date"> is given its value back after each
// digit; Firefox and some versions of Edge then restart the part being typed
// (« 2811 » became 02/81/1). Here the field keeps its own value while it has
// the focus; a value changed by the screen (a reset, a proposed date) is put
// back as soon as the field is not being typed in.
const DateInput = forwardRef(function DateInput({ value, defaultValue, type = 'date', ...rest }, outer) {
  const inner = useRef(null);
  // Given once: a changing defaultValue would rewrite the field too.
  const initial = useRef(value ?? defaultValue ?? '');
  const controlled = value !== undefined;
  const wanted = value ?? '';

  const setRef = (node) => {
    inner.current = node;
    if (typeof outer === 'function') outer(node);
    else if (outer) outer.current = node;
  };

  useEffect(() => {
    const node = inner.current;
    if (!node || !controlled || node.ownerDocument.activeElement === node) return;
    if (node.value !== wanted) node.value = wanted;
  }, [controlled, wanted]);

  return (
    <input
      ref={setRef}
      type={type}
      defaultValue={initial.current}
      {...rest}
    />
  );
});

export default DateInput;
