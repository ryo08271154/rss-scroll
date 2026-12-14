import { Directory, File, Paths } from "expo-file-system";

export async function saveFile(
  filename: string,
  content: string,
): Promise<File> {
  const file = new File(Paths.cache, filename);

  file.create({ overwrite: true });

  await file.write(content);

  return file;
}

export async function getFile(filename: string): Promise<string> {
  const file = new File(Paths.cache, filename);
  return await file.text();
}

export async function exportFile(file: File): Promise<Directory | undefined> {
  try {
    const directory = await Directory.pickDirectoryAsync();
    if (!directory.exists) return;

    await file.copy(directory);
    return directory;
  } catch (error) {
    console.error(error);
  }
}
