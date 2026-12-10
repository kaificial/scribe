import { useEffect, useRef, type ChangeEvent } from 'react';

// every way an image can arrive (file picker, drop, paste) ends up as a data url passed to onImage
export function useImageInput(onImage: (dataUrl: string) => void) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const onImageRef = useRef(onImage);
    onImageRef.current = onImage;

    const readFile = (file: Blob) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') onImageRef.current(reader.result);
        };
        reader.readAsDataURL(file);
    };

    const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) readFile(file);
    };

    const resetFileInput = () => {
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    useEffect(() => {
        const onPaste = (e: ClipboardEvent) => {
            const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
            const file = item?.getAsFile();
            if (file) readFile(file);
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, []);

    return { fileInputRef, onFileChange, readFile, resetFileInput };
}
