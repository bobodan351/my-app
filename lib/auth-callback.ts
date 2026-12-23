const CALLBACK_ORIGIN = "https://ssbtff.invalid";

export function getSafeCallbackPath(value: string | undefined) {
  if (!value?.startsWith("/") || value.startsWith("//")) {
    return "/";
  }

  try {
    const url = new URL(value, CALLBACK_ORIGIN);
    if (url.origin !== CALLBACK_ORIGIN || value.includes("\\")) {
      return "/";
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
