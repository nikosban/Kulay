import type { Project } from '../../types/project'
import { buildCssVariables, buildTokenModel, buildW3cTokens, slugify } from './designTokens'
import { triggerDownload } from './download'

export function exportProjectCss(project: Project): void {
  triggerDownload(
    new Blob([buildCssVariables(buildTokenModel(project))], { type: 'text/css' }),
    `${slugify(project.name)}-colors.css`,
  )
}

export function exportProjectW3c(project: Project): void {
  triggerDownload(
    new Blob([buildW3cTokens(buildTokenModel(project))], { type: 'application/json' }),
    `${slugify(project.name)}.tokens.json`,
  )
}
