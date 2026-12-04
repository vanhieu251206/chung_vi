/** Link mời: <app>/#/join/CODE */
export const inviteLink = (code: string, ref?: string) => `${location.origin}${location.pathname}#/join/${code}${ref ? '?ref=' + ref : ''}`
