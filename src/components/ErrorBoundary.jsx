import { Component } from 'react';

// Belt-and-braces for Q4 / Section 3 Scenario D: even with defensive
// parsing of the AI response, something downstream could still throw
// (a malformed value passed to a component that doesn't expect it,
// etc). This boundary stops that from taking down the whole page.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    // In a real app this would go to an error-tracking service.
    console.error('Unexpected UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card error-card">
          <h2>Something went wrong displaying this result</h2>
          <p>
            This part of the page hit an unexpected error. Your request wasn't lost -
            you can try analyzing again.
          </p>
          <button className="btn btn-secondary" onClick={() => this.setState({ hasError: false })}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
