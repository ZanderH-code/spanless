import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ImportPanel } from './ImportPanel'

describe('ImportPanel', () => {
  it('replaces the file input after an error is reset so the same file can be chosen again', () => {
    const props = { onFiles: vi.fn(), onSample: vi.fn(), onReset: vi.fn() }
    const { rerender } = render(
      <ImportPanel status="error" error={{ message: 'Import failed' }} {...props} />,
    )
    const failedInput = screen.getByLabelText('Choose log files')

    rerender(<ImportPanel status="idle" {...props} />)

    expect(screen.getByLabelText('Choose log files')).not.toBe(failedInput)
  })
})
