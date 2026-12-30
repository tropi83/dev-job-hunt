/** The fallback for the system errors expected here. Any other one is unexpected. */
export async function orElse<T, F>(
  codes: readonly string[],
  result: Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await result;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      codes.includes(String(error.code))
    ) {
      return fallback;
    }
    throw error;
  }
}
