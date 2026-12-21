import { useEffect, useState } from 'react';
import { message } from 'antd';
import { tr } from '../../i18n/format';
import { useProjects } from '../../modules/projects/hooks/useProjects';
import type { Project } from '../../types';
import { readFileAsDataUrl, validateInlineImageFile } from '../../utils/uploadValidation';

/**
 * Avatar del proyecto con guardado inmediato al subir la imagen. Lo comparten la
 * cabecera de «Acerca de» y el modal de edición del proyecto.
 */
export function useProjectLogoUpload(project: Project) {
  const { save: saveProject } = useProjects();
  const [logoPreview, setLogoPreview] = useState<string | undefined>(project.logo);
  const [isSavingLogo, setIsSavingLogo] = useState(false);

  useEffect(() => {
    setLogoPreview(project.logo);
  }, [project]);

  const persistProjectLogo = async (nextLogo?: string) => {
    setIsSavingLogo(true);

    try {
      await saveProject({
        ...project,
        logo: nextLogo,
      });
      return true;
    } catch (error) {
      console.error('Failed to persist project logo:', error);
      return false;
    } finally {
      setIsSavingLogo(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    if (!validateInlineImageFile(file)) return false;

    try {
      const base64 = await readFileAsDataUrl(file);
      const nextLogo = base64 || undefined;
      const previousLogo = project.logo;

      setLogoPreview(nextLogo);

      const persisted = await persistProjectLogo(nextLogo);
      if (!persisted) {
        setLogoPreview(previousLogo);
        message.error(tr('project.about.logo.save_failed'));
        return false;
      }

      message.success(tr('project.about.logo.updated'));
    } catch (error) {
      console.error('Failed to read project logo:', error);
      message.error(tr('project.about.logo.load_failed'));
    }

    return false;
  };

  // Quita el avatar: se guarda `logo` vacío (la API recibe `logoDataUrl: null`) y vuelven las iniciales.
  const handleLogoRemove = async () => {
    const previousLogo = project.logo;
    setLogoPreview(undefined);

    const persisted = await persistProjectLogo(undefined);
    if (!persisted) {
      setLogoPreview(previousLogo);
      message.error(tr('project.about.logo.remove_failed'));
      return false;
    }

    message.success(tr('project.about.logo.removed'));
    return true;
  };

  return { logoPreview, setLogoPreview, isSavingLogo, handleLogoUpload, handleLogoRemove };
}
