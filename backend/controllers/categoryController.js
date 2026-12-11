import {
  archiveCategory,
  createCategory,
  deleteCategory,
  getCategoryById,
  listCategories,
  updateCategory,
} from '../services/categoryService.js';

export async function list(req, res, next) {
  try {
    const categories = await listCategories(req.user._id, req.query);
    res.status(200).json({
      success: true,
      data: { categories },
    });
  } catch (error) {
    next(error);
  }
}

export async function create(req, res, next) {
  try {
    const category = await createCategory(req.user._id, req.body);
    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: { category },
    });
  } catch (error) {
    next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const category = await getCategoryById(req.user._id, req.params.id);
    res.status(200).json({
      success: true,
      data: { category },
    });
  } catch (error) {
    next(error);
  }
}

export async function update(req, res, next) {
  try {
    const category = await updateCategory(req.user._id, req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      data: { category },
    });
  } catch (error) {
    next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const result = await deleteCategory(req.user._id, req.params.id);
    res.status(200).json({
      success: true,
      message: 'Category deleted successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function archive(req, res, next) {
  try {
    const category = await archiveCategory(req.user._id, req.params.id, req.body?.isArchived);
    res.status(200).json({
      success: true,
      message: category.isArchived
        ? 'Category archived successfully'
        : 'Category unarchived successfully',
      data: { category },
    });
  } catch (error) {
    next(error);
  }
}
