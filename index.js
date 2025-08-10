  const express = require("express")
  const admin = require("firebase-admin")
  const serviceAccount = require("./serviceAccount.json")
  const jwt = require("jsonwebtoken")
  const utils = require("./utils")

  const secret_key = "50d9a6617dc08337b8956f9e"
  const app = express()
  const PORT = 8000
  app.use(express.json())

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  })

  const db = admin.firestore()
  const usersRef = db.collection("users")
  const postsRef = db.collection("posts")
  const commentsRef = db.collection("comments")

  const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.json({
        isSuccess: false,
        message: "Token is missing or not valid"
      });
    }

    const token = authHeader.split(" ")[1];
    try {
      const decodedToken = jwt.verify(token, secret_key);
      req.user = decodedToken;
      next();
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Invalid token",
        error: error.message
      });
    }
  }

  app.get("/", (req, res) => {
    res.send("Server is live");
  })

  app.post("/signUp", async (req, res) => {
    const { username, email, password, isPublic } = req.body

    if (!email || !password) {
      return res
      .json({
        isSuccess: false,
        message: "Email and Password are required",
        error: null
      })
    }

    try {
      const snapshot = await usersRef
        .where("email", "==", email)
        .get()
      if (!snapshot.empty) {
        return res
        .json({
          isSuccess: false,
          message: "Email already exists",
          error: null
        })
      }
      await usersRef.add({
        username,
        email,
        password,
        isPublic: isPublic ?? true,
        createdAt: new Date()
      })

      res.json({
        isSuccess: true,
        message: "User signed up successfully",
        error: null
      })

    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Sign up failed",
        error: error.message
      })
    }
  })

  app.post("/signIn", async (req, res) => {
    const { email, password } = req.body;

    try {
      const snapshot = await usersRef
        .where("email", "==", email)
        .where("password", "==", password)
        .get()

      if (snapshot.empty) {
        return res.json({
          isSuccess: false,
          message: "Email or password is incorrect",
          token: null,
          error: null
        })
      }

      const userDoc = snapshot.docs[0]
      const userData = userDoc.data()

      const user = {
        uid: userDoc.id,
        email: userData.email,
        username: userData.username
      }

      const token = jwt.sign(user, secret_key)
      res.json({
        isSuccess: true,
        message: "Sign in Successful",
        token: token,
        error: null
      })

    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Sign in Failed",
        token: null,
        error: error.message
      })
    }
  })

  //GET ALL USERS
  app.get("/users", verifyToken, async (req, res) => {
    const loggedInUid = req.user.uid
    try {
      const snapshot = await usersRef.get()
      const users = snapshot.docs
        .filter(doc =>
          doc.id !== loggedInUid
        )
        .map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            username: data.username,
            email: data.email,
            createdAt: utils.formatFirestoreTimestamp(data.createdAt)
          }
        })
      res.json({
        isSuccess: true,
        message: "Users fetched successfully",
        data: users,
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Failed to fetch users",
        data: null,
        error: error.message
      })
    }
  })

  //UPDATE USER
  app.put("/user", verifyToken, async (req, res) => {
    const userId = req.user.uid
    const username = req.body.username
    try {
      await usersRef.doc(userId).update({
        username: username
      })
      res.json({
        isSuccess: true,
        message: "User Updated Successfully",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Update Failed",
        error: error.message
      })
    }
  })

  // GET LOGGED IN USER
  app.get("/user", verifyToken, async (req, res) => {
    const loggedInUid = req.user.uid
    try {
      const doc = await usersRef.doc(loggedInUid).get()
      if (!doc.exists) {
        return res.json({
          isSuccess: false,
          message: "User not found",
          data: null,
          error: null
        })
      }
      const data = doc.data()
      const createdAt = data.createdAt
      res.json({
        isSuccess: true,
        message: "User fetched successfully",
        data: {
          id: doc.id,
          email: data.email,
          username: data.username,
          createdAt: utils.formatFirestoreTimestamp(createdAt)
        },
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "failed to get user",
        data: null,
        error: error.message
      })
    }
  })

  //DELETE USER
  app.delete("/user", verifyToken, async (req, res) => {
    const userId = req.user.uid
    try {
      await usersRef.doc(userId).delete()
      res.json({
        isSuccess: true,
        message: "User Deleted Successfully",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Delete Failed",
        error: error.message
      })
    }
  })

  // CREATE POST
  app.post("/post", verifyToken, async (req, res) => {
    const content = req.body.content
    const { username, uid } = req.user
    try {
      await postsRef
        .add({
          content,
          username,
          uid,
          createdAt: new Date()
        })
      res.json({
        isSuccess: true,
        message: "Post created successfully",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Post creation failed",
        error: error.message
      })
    }
  })

  //UPDATE POST
  app.put("/post/:id", verifyToken, async (req, res) => {
    const content = req.body.content
    const postId = req.params.id
    const userId = req.user.uid
    try {
      const postDoc = await postsRef.doc(postId).get()
      if (!postDoc.exists || postDoc.data().uid !== userId) {
        return res.json({
          isSuccess: false,
          message: "Unauthorized to update this post",
          error: null
        });
      }
      await postsRef.doc(postId).update({ content: content })
      res.json({
        isSuccess: true,
        message: "Post Updated Successfully",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Update Failed",
        error: error.message
      })
    }
  })

  //DELETE POST
  app.delete("/post/:id", verifyToken, async (req, res) => {
    const postId = req.params.id
    const userId = req.user.uid
    try {
      const postDoc = await postsRef.doc(postId).get()
      if (!postDoc.exists || postDoc.data().uid !== userId) {
        return res.json({
          isSuccess: false,
          message: "Unauthorized to delete this post",
          error: null
        });
      }
      await postsRef.doc(postId).delete()
      res.json({
        isSuccess: true,
        message: "Post Deleted Successfully",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Delete Failed",
        error: error.message
      })
    }
  })

  // GET ALL POSTS OF A USER
  app.get("/posts", verifyToken, async (req, res) => {
    try {
      const loggedInUid = req.user.uid
      const snapshot = await postsRef.where("uid", "==", loggedInUid).get()

      const posts = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: utils.formatFirestoreTimestamp(doc.data().createdAt)
      }))
      res.json({
        isSuccess: true,
        message: "Posts fetched successfully",
        data: posts,
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Failed to fetch posts",
        data: null,
        error: error.message
      })
    }
  })

  // GET ALL POSTS
  app.get("/allPosts", verifyToken, async (req, res) => {
    const loggedInUid = req.user.uid; // Get the UID of the logged-in user
    const posts = []; // Array to store filtered posts

    try {
      const snapshot = await postsRef.get(); // Get all posts from Firestore

      for (const doc of snapshot.docs) {
        const postData = doc.data(); // Get post data
        const postOwnerId = postData.uid; // Get UID of the user who made the post

        // Fetch the user document from users collection using post owner ID
        const userDoc = await usersRef.doc(postOwnerId).get();
        const userData = userDoc.data(); // Get user data

        // Check if the account is public or post is by the logged-in user
        const isPublic = userData?.isPublic ?? true; // Default to true if undefined

        if (isPublic || loggedInUid === postOwnerId) {
          // If user is public OR post is yours, include this post
          posts.push({
            id: doc.id,
            username: postData.username,
            content: postData.content,
            createdAt: utils.formatFirestoreTimestamp(postData.createdAt),
          })
        }
      }

      // Send filtered posts in response
      res.json({
        isSuccess: true,
        message: "Posts fetched successfully",
        data: posts,
        error: null,
      })

    } catch (error) {
      // Send error response if anything goes wrong
      res.json({
        isSuccess: false,
        message: "Failed to fetch posts",
        data: null,
        error: error.message,
      })
    }
  })


  //ADD COMMENT TO A POST
  app.post("/comment", verifyToken, async (req, res) => {
    const { uid, username } = req.user
    const { postId, comment } = req.body
    try {
      await commentsRef
        .add({
          postId,
          userId: uid,
          username,
          comment,
          createdAt: new Date()
        })
      res.json({
        isSuccess: true,
        message: "Comment added successfully",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Failed to add comment",
        error: error.message
      })
    }
  })


  //GET ALL COMMENTS OF A POST
  app.get("/comments", async (req, res) => {
    const { postId } = req.query
    try {
      const snapshot = await commentsRef
        .where("postId", "==", postId)
        .get()
      const comments = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: utils.formatFirestoreTimestamp(doc.data().createdAt)
      }))
      res.json({
        isSuccess: true,
        message: "Comments fetched successfully",
        data: comments,
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "failed to fetch comments",
        data: null,
        error: error.message
      })
    }
  })

  //DELETE COMMENT
  app.delete("/comment/:commentId", verifyToken, async (req, res) => {
    const { commentId } = req.params
    const uid = req.user.uid
    try {
      const commentDoc = await commentsRef
        .doc(commentId)
        .get()
      if (!commentDoc.exists || commentDoc.data().userId !== uid)
        return res.json({
          isSuccess: false,
          message: "Unauthorized to delete this post",
          error: null
        });

      await commentDoc.ref.delete()
      res.json({
        isSuccess: true,
        message: "Comment Deleted",
        error: null
      })
    } catch (error) {
      res.json({
        isSuccess: false,
        message: "Failed to delete comment",
        error: error.message
      })
    }
  })

  //UPDATE COMMENT
  app.put("/comment/:commentId", verifyToken, async (req, res) => {
    const { commentId } = req.params
    const { comment } = req.body
    const uid = req.user.uid
    try {
      const commentDoc = await commentsRef
        .doc(commentId)
        .get()

      if (!commentDoc.exists || commentDoc.data().userId !== uid)
        return res.json({
          isSuccess: false,
          message: "Unauthorized to update this comment",
          error: null
        })
      await commentsRef.doc(commentId).update({ comment: comment })
      return res.json({
        isSuccess: true,
        message: "Comment updated successfully",
        error: null
      });
    } catch (error) {
      return res.json({
        isSuccess: false,
        message: "Failed to update comment",
        error: error.message
      });
    }
  })

  app.listen(PORT, () => {
    console.log(`Server is running on Port : ${PORT}`);
  });

