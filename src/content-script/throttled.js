'use strict';

// run callback at most once per time window, on the trailing edge with the latest arguments
export function throttled(callback, time) {
  let throttleBlock = false;
  let lastArgs;
  return (...args) => {
    lastArgs = args;
    if (throttleBlock) return;
    throttleBlock = true;
    setTimeout(() => {
      throttleBlock = false;
      callback(...lastArgs);
    }, time);
  };
}
