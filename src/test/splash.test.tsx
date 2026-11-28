import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Splash from '../components/Splash'

describe('Splash de inicio', () => {
  it('muestra el lema y la barra, y se va a los 3 segundos', () => {
    vi.useFakeTimers()
    render(<Splash />)
    expect(screen.getByText('MiRepo: tus proyectos, en orden')).toBeInTheDocument()
    const bar = screen.getByRole('progressbar', { name: 'Cargando' })
    expect(bar).toHaveAttribute('aria-valuenow', '0')

    act(() => vi.advanceTimersByTime(1500))
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(45)
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeLessThan(100)

    act(() => vi.advanceTimersByTime(1500))
    expect(bar).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByTestId('splash')).toHaveClass('leaving')

    act(() => vi.advanceTimersByTime(400))
    expect(screen.queryByTestId('splash')).not.toBeInTheDocument()
  })
})
