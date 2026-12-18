type TokenGetter = () => string | null;
type BranchIdGetter = () => string | null;

let tokenGetter: TokenGetter | null = null;
let branchIdGetter: BranchIdGetter | null = null;

export function registerStoreApiBridge(getTokenFn: TokenGetter, getBranchIdFn: BranchIdGetter): void {
  tokenGetter = getTokenFn;
  branchIdGetter = getBranchIdFn;
}

export function getStoreToken(): string | null {
  try {
    return tokenGetter ? tokenGetter() : null;
  } catch {
    return null;
  }
}

export function getStoreActiveBranchId(): string | null {
  try {
    const id = branchIdGetter ? branchIdGetter() : null;
    if (!id || id === 'ALL') return null;
    return id;
  } catch {
    return null;
  }
}
