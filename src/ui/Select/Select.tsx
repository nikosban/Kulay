import { useId } from 'react'
import type { ReactNode, Ref, SelectHTMLAttributes } from 'react'
import { cx } from '../cx'
import { controlClass, errorClass, hintClass, labelClass } from '../field'
import type { FieldSize } from '../field'

export interface SelectOption {
  value: string
  label: ReactNode
  disabled?: boolean
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  options: readonly SelectOption[]
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode | boolean
  size?: FieldSize
  /** Classes for the wrapper (layout); the select itself is styled by the library. */
  className?: string
  selectClassName?: string
  ref?: Ref<HTMLSelectElement>
}

export function Select({
  options, label, hint, error, size = 'md', className, selectClassName, id, ...rest
}: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const hintId = `${selectId}-hint`
  const errorId = `${selectId}-error`
  const invalid = Boolean(error)
  const errorMessage = typeof error === 'boolean' ? null : error
  const describedBy = cx(hint ? hintId : null, errorMessage ? errorId : null) || undefined

  return (
    <div className={className}>
      {label && <label htmlFor={selectId} className={labelClass}>{label}</label>}
      <select
        id={selectId}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cx(controlClass(size, invalid), selectClassName)}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>
        ))}
      </select>
      {hint && <p id={hintId} className={hintClass}>{hint}</p>}
      {errorMessage && <p id={errorId} className={errorClass}>{errorMessage}</p>}
    </div>
  )
}
