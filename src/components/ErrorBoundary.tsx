import React from 'react';

interface Props {
    children: React.ReactNode;
}

interface State {
    hasError: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(): State {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('ErrorBoundary caught:', error, info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="bg-sheet p-10 text-center text-[14px]">
                    <p className="text-muted">Something went wrong.</p>
                    <button onClick={() => this.setState({ hasError: false })} className="btn mt-4">Try again</button>
                </div>
            );
        }
        return this.props.children;
    }
}
