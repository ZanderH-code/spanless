import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'

describe('Spanless import shell', () => {
  it('offers sample and local file import with a privacy statement', () => {
    render(<App onFiles={vi.fn()} onSample={vi.fn()} />)

    expect(
      screen.getByRole('heading', { name: /reconstruct request timelines/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try sample/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/choose log files/i)).toHaveAttribute('multiple')
    expect(screen.getByText(/never leave this browser tab/i)).toBeInTheDocument()
  })
})
