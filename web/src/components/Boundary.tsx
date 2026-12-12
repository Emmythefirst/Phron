import { Component, type ReactNode } from "react";

/** A screen that fails to draw says so and offers a reload, so it is never a blank page. Moving to another screen tries again. */
export class Boundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="pad" role="alert" style={{ paddingTop: 20 }}>
        <h1 className="h1">This screen did not load. <span className="dim">Reload the page to try again.</span></h1>
        <button className="btn btn-primary" style={{ marginTop: 20 }} onClick={() => window.location.reload()}>Reload</button>
      </main>
    );
  }
}
