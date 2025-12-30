/**
 * TypeScript Type Definitions
 */

// String literal types for SQLite (no native enums)
export type PostCategory = 'duyuru' | 'etkinlik' | 'kesinti' | 'acil' | 'haber' | 'proje' | 'cevre';
export type MediaType = 'image' | 'video';
export type NotificationType = 'new_post' | 'comment' | 'like' | 'announcement' | 'system';
export type UserRole = 'user' | 'admin' | 'moderator';

export interface UserProfile {
    id: number;
    phone: string;
    name: string;
    surname: string;
    profilePhotoUrl: string | null;
}

export interface PostResponse {
    id: number;
    title: string;
    content: string;
    category: PostCategory;
    isPinned: boolean;
    isImportant: boolean;
    media: MediaResponse[];
    likeCount: number;
    commentCount: number;
    viewCount: number;
    isLikedByMe: boolean;
    publishedAt: string;
    createdAt: string;
}

export interface MediaResponse {
    id: number;
    type: MediaType;
    url: string;
    thumbnailUrl: string | null;
    width?: number | null;
    height?: number | null;
    duration?: number | null;
}

export interface CommentResponse {
    id: number;
    postId: number;
    userId: number;
    userName: string;
    userPhotoUrl: string | null;
    content: string;
    likeCount: number;
    isLikedByMe: boolean;
    canEdit: boolean;
    canDelete: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface NotificationResponse {
    id: number;
    type: NotificationType;
    title: string;
    body: string;
    data: any;
    read: boolean;
    createdAt: string;
}

export interface PaginationResponse {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface ApiResponse<T> {
    data: T;
    pagination?: PaginationResponse;
}

export interface ApiError {
    error: true;
    message: string;
    code?: string;
    stack?: string;
}
