import JSZip from 'jszip'
import type { Project } from '../../types/project'
import { buildCssVariables, buildTailwindConfig, buildTokenModel, slugify } from './designTokens'
import { triggerDownload } from './download'

export async function buildTailwindZip(project: Pick<Project, 'palettes' | 'theme'>): Promise<Blob> {
  const model = buildTokenModel(project)
  const zip = new JSZip()
  zip.file('tailwind.config.js', buildTailwindConfig(model))
  zip.file('colors.css', buildCssVariables(model))
  return zip.generateAsync({ type: 'blob' })
}

export async function exportProjectTailwind(project: Project): Promise<void> {
  triggerDownload(await buildTailwindZip(project), `${slugify(project.name)}-tailwind.zip`)
}
