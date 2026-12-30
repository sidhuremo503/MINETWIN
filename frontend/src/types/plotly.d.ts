declare module 'plotly.js-dist-min' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Plotly: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    react: (root: HTMLElement, data: any[], layout?: Record<string, any>, config?: Record<string, any>) => Promise<HTMLElement>
    purge: (root: HTMLElement) => void
    Plots: {
      resize: (root: HTMLElement) => void
    }
  }
  export default Plotly
}
