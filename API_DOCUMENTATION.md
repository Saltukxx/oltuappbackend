# Oltu Belediyesi Backend API Documentation

## Overview

This is the backend API for the Oltu Belediyesi (Municipality) mobile application. It provides a complete RESTful API for user authentication, content management, comments, notifications, and file uploads.

## Table of Contents

- [Authentication](#authentication)
- [Posts](#posts)
- [Comments](#comments)
- [Notifications](#notifications)
- [Profile](#profile)
- [Admin](#admin)
- [File Upload](#file-upload)
- [Error Handling](#error-handling)
- [Rate Limiting](#rate-limiting)

## Base URL

```
http://localhost:3001/v1
```

## Authentication

All authentication endpoints are under `/v1/auth`.

### Send Verification Code

Send SMS verification code to user's phone.

**Endpoint:** `POST /v1/auth/send-code`

**Rate Limit:** 3 requests per hour

**Request Body:**
```json
{
  "phone": "05XXXXXXXXX"
}
```

**Response:**
```json
{
  "success": true,
  "expiresIn": 300
}
```

### Verify Code

Verify SMS code and receive authentication tokens.

**Endpoint:** `POST /v1/auth/verify-code`

**Rate Limit:** 5 requests per 15 minutes

**Request Body:**
```json
{
  "phone": "05XXXXXXXXX",
  "code": "123456",
  "name": "Ahmet",
  "surname": "Yılmaz"
}
```

**Response:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "phone": "05XXXXXXXXX",
    "name": "Ahmet",
    "surname": "Yılmaz",
    "profilePhotoUrl": null,
    "role": "user"
  },
  "isNewUser": false
}
```

### Refresh Token

Refresh access token using refresh token.

**Endpoint:** `POST /v1/auth/refresh`

**Request Body:**
```json
{
  "refreshToken": "your-refresh-token"
}
```

**Response:**
```json
{
  "token": "new-access-token",
  "refreshToken": "new-refresh-token"
}
```

### Verify Token

Verify current token and get user info.

**Endpoint:** `GET /v1/auth/verify`

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "id": 1,
  "phone": "05XXXXXXXXX",
  "name": "Ahmet",
  "surname": "Yılmaz",
  "profilePhotoUrl": null,
  "role": "user"
}
```

### Logout

Invalidate refresh token.

**Endpoint:** `POST /v1/auth/logout`

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "refreshToken": "your-refresh-token"
}
```

## Posts

### Get Posts

Get paginated list of posts with optional filtering.

**Endpoint:** `GET /v1/posts`

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 50)
- `category` (optional): Filter by category (duyuru, etkinlik, kesinti, acil, haber, proje, cevre)
- `search` (optional): Search in title and content

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "title": "Post Title",
      "content": "Post content...",
      "category": "duyuru",
      "isPinned": false,
      "isImportant": false,
      "media": [],
      "likeCount": 10,
      "commentCount": 5,
      "viewCount": 100,
      "isLikedByMe": false,
      "publishedAt": "2025-01-01T00:00:00.000Z",
      "createdAt": "2025-01-01T00:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

### Get Single Post

Get detailed information about a specific post.

**Endpoint:** `GET /v1/posts/:id`

**Response:** Same as single post object above

### Haberler (News)

Dedicated endpoints for news posts (`category: haber`). Response shape matches `/v1/posts`.

**List news:** `GET /v1/haberler`

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 50)
- `search` (optional): Search in title and content

**Example:** `GET /v1/haberler?limit=3`

**Get single news item:** `GET /v1/haberler/:id`

Returns 404 if the post does not exist or is not category `haber`.

### Like Post

Like a post.

**Endpoint:** `POST /v1/posts/:id/like`

**Headers:**
```
Authorization: Bearer <token>
```

**Rate Limit:** 100 requests per hour

**Response:**
```json
{
  "liked": true,
  "likeCount": 11
}
```

### Unlike Post

Remove like from a post.

**Endpoint:** `DELETE /v1/posts/:id/like`

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "liked": false,
  "likeCount": 10
}
```

### Get Post Comments

Get comments for a specific post.

**Endpoint:** `GET /v1/posts/:id/comments`

**Query Parameters:**
- `page` (optional): Page number
- `limit` (optional): Items per page

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "postId": 1,
      "userId": 2,
      "userName": "Ahmet Yılmaz",
      "userPhotoUrl": null,
      "content": "Great post!",
      "likeCount": 3,
      "isLikedByMe": false,
      "canEdit": false,
      "canDelete": false,
      "createdAt": "2025-01-01T00:00:00.000Z",
      "updatedAt": "2025-01-01T00:00:00.000Z"
    }
  ],
  "pagination": {...}
}
```

### Create Comment

Add a comment to a post.

**Endpoint:** `POST /v1/posts/:id/comments`

**Headers:**
```
Authorization: Bearer <token>
```

**Rate Limit:** 20 comments per hour

**Request Body:**
```json
{
  "content": "This is a comment"
}
```

## Comments

### Update Comment

Edit a comment (within 5 minutes of creation).

**Endpoint:** `PATCH /v1/comments/:id`

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "content": "Updated comment text"
}
```

### Delete Comment

Delete your own comment.

**Endpoint:** `DELETE /v1/comments/:id`

**Headers:**
```
Authorization: Bearer <token>
```

**Response:** 204 No Content

### Like Comment

Like a comment.

**Endpoint:** `POST /v1/comments/:id/like`

**Headers:**
```
Authorization: Bearer <token>
```

### Unlike Comment

Remove like from a comment.

**Endpoint:** `DELETE /v1/comments/:id/like`

**Headers:**
```
Authorization: Bearer <token>
```

## Notifications

### Get Notifications

Get user's notifications.

**Endpoint:** `GET /v1/notifications`

**Headers:**
```
Authorization: Bearer <token>
```

**Query Parameters:**
- `page` (optional): Page number
- `limit` (optional): Items per page

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "type": "comment",
      "title": "New Comment",
      "body": "Someone commented on your post",
      "data": {"postId": 1},
      "read": false,
      "createdAt": "2025-01-01T00:00:00.000Z"
    }
  ],
  "unreadCount": 5,
  "pagination": {...}
}
```

### Mark as Read

Mark a notification as read.

**Endpoint:** `POST /v1/notifications/:id/read`

**Headers:**
```
Authorization: Bearer <token>
```

### Mark All as Read

Mark all notifications as read.

**Endpoint:** `POST /v1/notifications/read-all`

**Headers:**
```
Authorization: Bearer <token>
```

## Profile

### Get Profile

Get user profile with statistics.

**Endpoint:** `GET /v1/profile`

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "user": {
    "id": 1,
    "phone": "05XXXXXXXXX",
    "name": "Ahmet",
    "surname": "Yılmaz",
    "profilePhotoUrl": null
  },
  "stats": {
    "likeCount": 10,
    "commentCount": 5,
    "daysSinceJoined": 30
  }
}
```

### Update Profile

Update user profile information.

**Endpoint:** `PATCH /v1/profile`

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "name": "Mehmet",
  "surname": "Demir"
}
```

### Get Liked Posts

Get posts liked by the user.

**Endpoint:** `GET /v1/profile/liked-posts`

**Headers:**
```
Authorization: Bearer <token>
```

**Query Parameters:**
- `page` (optional): Page number
- `limit` (optional): Items per page

### Get User Comments

Get comments made by the user.

**Endpoint:** `GET /v1/profile/comments`

**Headers:**
```
Authorization: Bearer <token>
```

**Query Parameters:**
- `page` (optional): Page number
- `limit` (optional): Items per page

## Admin

All admin endpoints require admin or moderator role.

### Create Post

Create a new post.

**Endpoint:** `POST /v1/admin/posts`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Request Body:**
```json
{
  "title": "Post Title",
  "content": "Post content...",
  "category": "duyuru",
  "isPinned": false,
  "isImportant": false,
  "media": [
    {
      "type": "image",
      "url": "https://example.com/image.jpg",
      "thumbnailUrl": "https://example.com/thumb.jpg"
    }
  ]
}
```

### Update Post

Update an existing post.

**Endpoint:** `PATCH /v1/admin/posts/:id`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Request Body:**
```json
{
  "title": "Updated Title",
  "isPinned": true
}
```

### Delete Post

Delete a post.

**Endpoint:** `DELETE /v1/admin/posts/:id`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Response:** 204 No Content

### Delete Comment (Admin)

Delete any comment.

**Endpoint:** `DELETE /v1/admin/comments/:id`

**Headers:**
```
Authorization: Bearer <admin-token>
```

### Get Statistics

Get platform statistics.

**Endpoint:** `GET /v1/admin/stats`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Response:**
```json
{
  "users": {
    "total": 1000,
    "active": 950,
    "newThisWeek": 50
  },
  "content": {
    "posts": 100,
    "comments": 500,
    "likes": 2000
  }
}
```

### Get Users

Get all users with pagination.

**Endpoint:** `GET /v1/admin/users`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Query Parameters:**
- `page` (optional): Page number
- `limit` (optional): Items per page
- `search` (optional): Search by phone, name, or surname

### Update User Role

Change user role.

**Endpoint:** `PATCH /v1/admin/users/:id/role`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Request Body:**
```json
{
  "role": "moderator"
}
```

Valid roles: `user`, `moderator`, `admin`

### Update User Status

Activate or deactivate a user.

**Endpoint:** `PATCH /v1/admin/users/:id/status`

**Headers:**
```
Authorization: Bearer <admin-token>
```

**Request Body:**
```json
{
  "isActive": false
}
```

## File Upload

### Upload Profile Photo

Upload or update profile photo.

**Endpoint:** `POST /v1/upload/profile-photo`

**Headers:**
```
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

**Rate Limit:** 10 uploads per hour

**Form Data:**
- `profilePhoto`: Image file (JPEG, PNG, WebP, GIF)
- Max size: 5MB

**Response:**
```json
{
  "message": "Profile photo updated",
  "user": {
    "id": 1,
    "profilePhotoUrl": "http://localhost:3001/uploads/profiles/abc123.jpg"
  },
  "file": {
    "url": "http://localhost:3001/uploads/profiles/abc123.jpg",
    "filename": "abc123.jpg",
    "size": 123456,
    "mimetype": "image/jpeg"
  }
}
```

### Upload Post Media

Upload media files for posts.

**Endpoint:** `POST /v1/upload/post-media`

**Headers:**
```
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

**Rate Limit:** 10 uploads per hour

**Form Data:**
- `media`: Array of image/video files
- Max 10 files per request
- Max size per file: 5MB
- Allowed types: JPEG, PNG, WebP, GIF, MP4, MOV, AVI, WebM

**Response:**
```json
{
  "message": "Files uploaded successfully",
  "files": [
    {
      "type": "image",
      "url": "http://localhost:3001/uploads/images/abc123.jpg",
      "filename": "abc123.jpg",
      "size": 123456,
      "mimetype": "image/jpeg"
    }
  ]
}
```

### Remove Profile Photo

Remove profile photo.

**Endpoint:** `DELETE /v1/upload/profile-photo`

**Headers:**
```
Authorization: Bearer <token>
```

## Error Handling

All error responses follow this format:

```json
{
  "error": true,
  "message": "Error description",
  "code": "ERROR_CODE",
  "errors": [
    {
      "field": "fieldName",
      "message": "Validation error message"
    }
  ]
}
```

### Common Error Codes

- `AUTH_REQUIRED`: Authentication required
- `INVALID_TOKEN`: Invalid or expired token
- `VALIDATION_ERROR`: Request validation failed
- `NOT_FOUND`: Resource not found
- `FORBIDDEN`: Insufficient permissions
- `TOO_MANY_REQUESTS`: Rate limit exceeded

### HTTP Status Codes

- `200`: Success
- `201`: Created
- `204`: No Content
- `400`: Bad Request
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `429`: Too Many Requests
- `500`: Internal Server Error

## Rate Limiting

The API implements rate limiting to prevent abuse:

- **General API**: 100 requests per 15 minutes
- **SMS Verification**: 3 requests per hour
- **Authentication**: 5 requests per 15 minutes
- **Comments**: 20 per hour
- **Likes**: 100 per hour
- **File Uploads**: 10 per hour

Rate limit headers are included in responses:

```
RateLimit-Limit: 100
RateLimit-Remaining: 95
RateLimit-Reset: 1640000000
```

## Security

### Input Sanitization

All user input is automatically sanitized to prevent XSS attacks.

### CORS

CORS is configured to only allow requests from whitelisted origins in production.

### File Upload Security

- File types are strictly validated
- File sizes are limited
- Filenames are randomized to prevent directory traversal attacks
- Files are stored outside the web root

### Authentication

- JWT tokens with short expiry times
- Refresh token rotation on use
- Tokens stored securely in database
- Account lockout after failed attempts (via rate limiting)

## Phone Number Format

Turkish phone numbers are accepted in the following formats:
- `05XXXXXXXXX` (11 digits starting with 05)
- `+905XXXXXXXXX` (with country code)
- `905XXXXXXXXX` (without + sign)

All formats are normalized to `05XXXXXXXXX` internally.
