import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode, Ref } from 'react'
import { cx } from '../cx'
import { controlClass, errorClass, hintClass, labelClass } from '../field'
import type { FieldSize } from '../field'

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: ReactNode
  hint?: ReactNode
  /** A message shows under the field; `true` only marks it invalid. */
  error?: ReactNode | boolean
  size?: FieldSize
  /** Classes for the wrapper (layout); the input itself is styled by the library. */
  className?: string
  inputClassName?: string
  ref?: Ref<HTMLInputElement>
}

export function TextInput({
  label, hint, error, size = 'md', className, inputClassName, id, type = 'text', ...rest
}: TextInputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`
  const invalid = Boolean(error)
  const errorMessage = typeof error === 'boolean' ? null : error
  const describedBy = cx(hint ? hintId : null, errorMessage ? errorId : null) || undefined

  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className={labelClass}>{label}</label>}
      <input
        id={inputId}
        type={type}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cx(controlClass(size, invalid), inputClassName)}
        {...rest}
      />
      {hint && <p id={hintId} className={hintClass}>{hint}</p>}
      {errorMessage && <p id={errorId} className={errorClass}>{errorMessage}</p>}
    </div>
  )
}
